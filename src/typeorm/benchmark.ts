import { faker } from '@faker-js/faker';
import { Bench } from 'tinybench';
import { DataSource } from 'typeorm';
import type { ArgumentsCamelCase, Argv, CommandModule } from 'yargs';

import { env } from '../environment.js';
import { Address } from './entities/address.entity.js';
import { Customer } from './entities/customer.entity.js';
import { Order } from './entities/order.entity.js';
import { Product } from './entities/product.entity.js';

export default class BenchmarkCommand implements CommandModule {
  command = 'typeorm';
  describe = 'TypeORM benchmark';

  builder(args: Argv) {
    args
      .option('c', {
        alias: 'count',
        type: 'number',
        desc: 'Number of entities per benchmark iteration',
        default: 10_000,
      })
      .option('r', {
        alias: 'rounds',
        type: 'number',
        desc: 'Number of benchmark iterations (runs) per task',
        default: 10,
      });

    return args;
  }

  async handler(args: ArgumentsCamelCase<object>) {
    const dataSource = new DataSource({
      type: 'postgres',
      host: env.pg.host,
      port: env.pg.port,
      username: env.pg.user,
      password: env.pg.password,
      database: 'type_orm_benchmark',
      entities: [Customer, Address, Order, Product],
      synchronize: true,
    });

    await dataSource.initialize();

    const count = <number>args.count;
    const rounds = <number>args.rounds;

    const bench = new Bench({ name: 'TypeORM', iterations: rounds, warmupIterations: 2, warmup: true });

    // Native bulk insert: one INSERT with N rows.
    bench.add(
      `insert ${count} customers via Repository`,
      async () => {
        const repository = dataSource.getRepository(Customer);

        await repository.insert(
          Array.from({ length: count }, () => ({
            email: faker.internet.email(),
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
          })),
        );
      },
      { async: true },
    );

    // ORM-style: create entities + save(array).
    bench.add(
      `save ${count} customers via EntityManager`,
      async () => {
        const em = dataSource.createEntityManager();

        const customers = em.create(
          Customer,
          Array.from({ length: count }, () => ({
            email: faker.internet.email(),
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
          })),
        );

        await em.save(customers);
      },
      { async: true },
    );

    bench.add(
      `find all customers via EntityManager`,
      async () => {
        const em = dataSource.createEntityManager();

        await em.find(Customer, {});
      },
      { async: true },
    );

    bench.add(
      `find customers via Repository`,
      async () => {
        const repository = dataSource.getRepository(Customer);

        await repository.find({});
      },
      { async: true },
    );

    // Analogous to Mikro-ORM: find all → mutate in memory → one save (no N update() in loop).
    bench.add(
      `find and update ${count} customers via EntityManager`,
      async () => {
        const em = dataSource.createEntityManager();

        const customers = await em.find(Customer, { take: count });
        customers.forEach((customer) => customer.level++);

        await em.save(customers);
      },
      { async: true },
    );

    await bench.run();

    console.log(`${bench.name} (${rounds} iterations, ${count.toLocaleString()} entities each)`);
    console.table(bench.table());

    await dataSource.destroy();
  }
}
