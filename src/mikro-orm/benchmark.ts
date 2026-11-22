import { defineConfig, MikroORM } from '@mikro-orm/postgresql';
import { Bench } from 'tinybench';
import type { ArgumentsCamelCase, CommandModule } from 'yargs';

import { type BenchmarkArgs, benchmarkOptions } from '../benchmark-options.js';
import { CustomerTable, createFixtures } from '../fixtures.js';
import { variables } from '../variables.js';
import { Address } from './entities/address.entity.js';
import { Customer } from './entities/customer.entity.js';
import { Order } from './entities/order.entity.js';
import { Product } from './entities/product.entity.js';

const DATABASE = 'mikro_orm_benchmark';

export default class BenchmarkCommand implements CommandModule<object, BenchmarkArgs> {
  command = 'mikro-orm';
  describe = 'MikroORM benchmark';
  builder = benchmarkOptions;

  async handler({ count, rounds }: ArgumentsCamelCase<BenchmarkArgs>) {
    const orm = await MikroORM.init(
      defineConfig({
        dbName: DATABASE,
        user: variables.pg.user,
        password: variables.pg.password,
        host: variables.pg.host,
        port: variables.pg.port,
        entities: [Customer, Address, Order, Product],
      }),
    );

    // Drop and recreate the tables on every run, like the Prisma benchmark does.
    // ensureDatabase only creates the schema together with a new database, not in an existing one.
    await orm.schema.refresh();

    const table = await CustomerTable.connect(DATABASE);
    const fixtures = createFixtures(table, count);

    const bench = new Bench({ name: 'MikroORM', iterations: rounds, warmupIterations: 2, warmup: true });

    // Native bulk insert (one INSERT with N rows).
    bench.add(
      `insertMany ${count} customers via EntityManager`,
      async () => {
        const em = orm.em.fork();

        await em.insertMany(Customer, fixtures.rows());

        em.clear();
      },
      { async: true, ...fixtures.insert },
    );

    // Unit of Work: create in loop (em.create persists by default, persistOnCreate: true), then single flush.
    bench.add(
      `persist ${count} customers via EntityManager`,
      async () => {
        const em = orm.em.fork();

        for (const row of fixtures.rows()) {
          em.create(Customer, row);
        }

        await em.flush();
        em.clear();
      },
      { async: true, ...fixtures.insert },
    );

    bench.add(
      `find customers via EntityManager`,
      async () => {
        const em = orm.em.fork();

        await em.findAll(Customer);
      },
      { async: true, ...fixtures.find },
    );

    bench.add(
      `find all customers via Repository`,
      async () => {
        const em = orm.em.fork();

        const repository = em.getRepository(Customer);
        await repository.findAll();
      },
      { async: true, ...fixtures.find },
    );

    bench.add(
      `find and update ${count} customers via EntityManager`,
      async () => {
        const em = orm.em.fork();

        const customers = await em.findAll(Customer, { limit: count });
        customers.forEach((customer) => customer.level++);

        await em.flush();
        em.clear();
      },
      { async: true, ...fixtures.update },
    );

    // Same SQL for every ORM: one UPDATE per row by id, no RETURNING, in one transaction.
    // nativeUpdate skips the onUpdate hook, so updatedAt is set explicitly.
    bench.add(
      `update ${count} customers one by one`,
      async () => {
        await orm.em.fork().transactional(async (em) => {
          for (const row of fixtures.stored()) {
            await em.nativeUpdate(Customer, { id: row.id }, { level: row.level + 1, updatedAt: new Date() });
          }
        });
      },
      { async: true, ...fixtures.update },
    );

    await bench.run();

    console.log(`${bench.name} (${rounds} iterations, ${count.toLocaleString()} entities each)`);
    console.table(bench.table());

    await table.close();
    await orm.close();
  }
}
