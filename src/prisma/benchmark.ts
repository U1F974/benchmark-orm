import { PrismaPg } from '@prisma/adapter-pg';
import { Bench } from 'tinybench';
import type { ArgumentsCamelCase, CommandModule } from 'yargs';

import { type BenchmarkArgs, benchmarkOptions } from '../benchmark-options.js';
import { CustomerTable, createFixtures } from '../fixtures.js';
import { variables } from '../variables.js';
import { PrismaClient } from './generated/client.js';
import { migration } from './migration.js';

const DATABASE = 'prisma_benchmark';

export default class BenchmarkCommand implements CommandModule<object, BenchmarkArgs> {
  command = 'prisma';
  describe = 'Prisma benchmark';
  builder = benchmarkOptions;

  async handler({ count, rounds }: ArgumentsCamelCase<BenchmarkArgs>) {
    const prisma = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: `postgresql://${variables.pg.user}:${variables.pg.password}@${variables.pg.host}:${variables.pg.port}/${DATABASE}?schema=public`,
      }),
      // With driver adapters $transaction([...]) has a 5 s timeout, 10k queries can exceed it on a busy machine.
      transactionOptions: { timeout: 60_000 },
    });

    await migration(prisma);

    const table = await CustomerTable.connect(DATABASE);
    const fixtures = createFixtures(table, count);

    const bench = new Bench({ name: 'Prisma', iterations: rounds, warmupIterations: 2, warmup: true });

    // Native bulk insert (one INSERT with N rows).
    bench.add(
      `createMany ${count} customers`,
      async () => {
        await prisma.customer.createMany({ data: fixtures.rows() });
      },
      { async: true, ...fixtures.insert },
    );

    // ORM-style: N creates in one transaction (like persist + flush).
    bench.add(
      `create ${count} customers in transaction`,
      async () => {
        await prisma.$transaction(fixtures.rows().map((data) => prisma.customer.create({ data })));
      },
      { async: true, ...fixtures.insert },
    );

    bench.add(
      `find many customers`,
      async () => {
        await prisma.customer.findMany();
      },
      { async: true, ...fixtures.find },
    );

    // Find all -> update each in transaction (analogous to flush/save).
    bench.add(
      `find and update ${count} customers`,
      async () => {
        const customers = await prisma.customer.findMany({ take: count });

        await prisma.$transaction(
          customers.map((c) => prisma.customer.update({ where: { id: c.id }, data: { level: c.level + 1 } })),
        );
      },
      { async: true, ...fixtures.update },
    );

    // Same SQL for every ORM: one UPDATE per row by id, no RETURNING, in one transaction.
    // updateMany is used because update always returns the updated row.
    bench.add(
      `update ${count} customers one by one`,
      async () => {
        await prisma.$transaction(
          fixtures.stored().map((row) =>
            prisma.customer.updateMany({
              where: { id: row.id },
              data: { level: row.level + 1, updatedAt: new Date() },
            }),
          ),
        );
      },
      { async: true, ...fixtures.update },
    );

    await bench.run();

    console.log(`${bench.name} (${rounds} iterations, ${count.toLocaleString()} entities each)`);
    console.table(bench.table());

    await table.close();
    await prisma.$disconnect();
  }
}
