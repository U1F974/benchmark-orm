import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { Bench } from 'tinybench';
import type { ArgumentsCamelCase, CommandModule } from 'yargs';

import { type BenchmarkArgs, benchmarkOptions } from '../benchmark-options.js';
import { CustomerTable, createFixtures } from '../fixtures.js';
import { variables } from '../variables.js';
import * as schema from './schema.js';

const { customers } = schema;

const DATABASE = 'drizzle_benchmark';

export default class BenchmarkCommand implements CommandModule<object, BenchmarkArgs> {
  command = 'drizzle';
  describe = 'Drizzle ORM benchmark (run `yarn drizzle:push` first)';
  builder = benchmarkOptions;

  async handler({ count, rounds }: ArgumentsCamelCase<BenchmarkArgs>) {
    const pool = new pg.Pool({ ...variables.pg, database: DATABASE });

    const db = drizzle({ client: pool, schema });

    const table = await CustomerTable.connect(DATABASE);
    const fixtures = createFixtures(table, count);

    const bench = new Bench({ name: 'Drizzle', iterations: rounds, warmupIterations: 2, warmup: true });

    // Native bulk insert (one INSERT with N rows).
    bench.add(
      `insert ${count} customers`,
      async () => {
        await db.insert(customers).values(fixtures.rows());
      },
      { async: true, ...fixtures.insert },
    );

    // ORM-style: N inserts in one transaction (no unit of work in Drizzle, same approach as Prisma).
    bench.add(
      `insert ${count} customers in transaction`,
      async () => {
        await db.transaction(async (tx) => {
          for (const row of fixtures.rows()) {
            await tx.insert(customers).values(row);
          }
        });
      },
      { async: true, ...fixtures.insert },
    );

    bench.add(
      `find customers via select`,
      async () => {
        await db.select().from(customers);
      },
      { async: true, ...fixtures.find },
    );

    bench.add(
      `find customers via query API`,
      async () => {
        await db.query.customers.findMany();
      },
      { async: true, ...fixtures.find },
    );

    // Find all -> update each in transaction (same approach as Prisma).
    bench.add(
      `find and update ${count} customers`,
      async () => {
        const rows = await db.select().from(customers).limit(count);

        await db.transaction(async (tx) => {
          for (const row of rows) {
            await tx
              .update(customers)
              .set({ level: row.level + 1 })
              .where(eq(customers.id, row.id));
          }
        });
      },
      { async: true, ...fixtures.update },
    );

    // Same SQL for every ORM: one UPDATE per row by id, no RETURNING, in one transaction.
    bench.add(
      `update ${count} customers one by one`,
      async () => {
        await db.transaction(async (tx) => {
          for (const row of fixtures.stored()) {
            await tx
              .update(customers)
              .set({ level: row.level + 1, updatedAt: new Date() })
              .where(eq(customers.id, row.id));
          }
        });
      },
      { async: true, ...fixtures.update },
    );

    await bench.run();

    console.log(`${bench.name} (${rounds} iterations, ${count.toLocaleString()} entities each)`);
    console.table(bench.table());

    await table.close();
    await pool.end();
  }
}
