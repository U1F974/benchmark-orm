import { Bench } from 'tinybench';
import { DataSource } from 'typeorm';
import type { ArgumentsCamelCase, CommandModule } from 'yargs';

import { type BenchmarkArgs, benchmarkOptions } from '../benchmark-options.js';
import { CustomerTable, createFixtures } from '../fixtures.js';
import { variables } from '../variables.js';
import { Address } from './entities/address.entity.js';
import { Customer } from './entities/customer.entity.js';
import { Order } from './entities/order.entity.js';
import { Product } from './entities/product.entity.js';

const DATABASE = 'type_orm_benchmark';

export default class BenchmarkCommand implements CommandModule<object, BenchmarkArgs> {
  command = 'typeorm';
  describe = 'TypeORM benchmark';
  builder = benchmarkOptions;

  async handler({ count, rounds }: ArgumentsCamelCase<BenchmarkArgs>) {
    const dataSource = new DataSource({
      type: 'postgres',
      host: variables.pg.host,
      port: variables.pg.port,
      username: variables.pg.user,
      password: variables.pg.password,
      database: DATABASE,
      entities: [Customer, Address, Order, Product],
      synchronize: true,
    });

    await dataSource.initialize();

    const table = await CustomerTable.connect(DATABASE);
    const fixtures = createFixtures(table, count);

    const bench = new Bench({ name: 'TypeORM', iterations: rounds, warmupIterations: 2, warmup: true });

    // Native bulk insert: one INSERT with N rows.
    bench.add(
      `insert ${count} customers via Repository`,
      async () => {
        const repository = dataSource.getRepository(Customer);

        await repository.insert(fixtures.rows());
      },
      { async: true, ...fixtures.insert },
    );

    // ORM-style: create entities + save(array).
    bench.add(
      `save ${count} customers via EntityManager`,
      async () => {
        const em = dataSource.createEntityManager();

        const customers = em.create(Customer, fixtures.rows());

        await em.save(customers);
      },
      { async: true, ...fixtures.insert },
    );

    bench.add(
      `find all customers via EntityManager`,
      async () => {
        const em = dataSource.createEntityManager();

        await em.find(Customer, {});
      },
      { async: true, ...fixtures.find },
    );

    bench.add(
      `find customers via Repository`,
      async () => {
        const repository = dataSource.getRepository(Customer);

        await repository.find({});
      },
      { async: true, ...fixtures.find },
    );

    // Analogous to Mikro-ORM: find all -> mutate in memory -> one save (no N update() in loop).
    bench.add(
      `find and update ${count} customers via EntityManager`,
      async () => {
        const em = dataSource.createEntityManager();

        const customers = await em.find(Customer, { take: count });
        customers.forEach((customer) => customer.level++);

        await em.save(customers);
      },
      { async: true, ...fixtures.update },
    );

    // Same SQL for every ORM: one UPDATE per row by id, no RETURNING, in one transaction.
    bench.add(
      `update ${count} customers one by one`,
      async () => {
        await dataSource.transaction(async (em) => {
          for (const row of fixtures.stored()) {
            await em.update(Customer, { id: row.id }, { level: row.level + 1, updatedAt: new Date() });
          }
        });
      },
      { async: true, ...fixtures.update },
    );

    await bench.run();

    console.log(`${bench.name} (${rounds} iterations, ${count.toLocaleString()} entities each)`);
    console.table(bench.table());

    await table.close();
    await dataSource.destroy();
  }
}
