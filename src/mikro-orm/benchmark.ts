import { faker } from '@faker-js/faker';
import { defineConfig, MikroORM } from '@mikro-orm/postgresql';
import { Bench } from 'tinybench';
import type { ArgumentsCamelCase, Argv, CommandModule } from 'yargs';

import { env } from '../environment.js';
import { Address } from './entitites/address.entity.js';
import { Customer } from './entitites/customer.entity.js';
import { Order } from './entitites/order.entity.js';
import { Product } from './entitites/product.entity.js';

export default class BenchmarkCommand implements CommandModule {
  command = 'mikro-orm';
  describe = 'MikroORM benchmark';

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
    const orm = await MikroORM.init(
      defineConfig({
        dbName: 'mikro_orm_benchmark',
        user: env.pg.user,
        password: env.pg.password,
        host: env.pg.host,
        port: env.pg.port,
        entities: [Customer, Address, Order, Product],
        ensureDatabase: { truncate: true, create: true, clear: true },
      }),
    );

    const count = <number>args.count;
    const rounds = <number>args.rounds;

    const bench = new Bench({ name: 'MikroORM', iterations: rounds, warmupIterations: 2, warmup: true });

    // Native bulk insert (one INSERT with N rows).
    bench.add(
      `insertMany ${count} customers via EntityManager`,
      async () => {
        const em = orm.em.fork();

        await em.insertMany(
          Customer,
          Array.from({ length: count }, () => ({
            email: faker.internet.email(),
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
          })),
        );

        em.clear();
      },
      { async: true },
    );

    // Unit of Work: create + persist in loop, then single flush.
    bench.add(
      `persist ${count} customers via EntityManager`,
      async () => {
        const em = orm.em.fork();

        for (let c = 0; c < count; c++) {
          const customer = em.create(Customer, {
            email: faker.internet.email(),
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
          });

          em.persist(customer);
        }

        await em.flush();
        em.clear();
      },
      { async: true },
    );

    bench.add(
      `find customers via EntityManager`,
      async () => {
        const em = orm.em.fork();

        await em.findAll(Customer);
      },
      { async: true },
    );

    bench.add(
      `find all customers via Repository`,
      async () => {
        const em = orm.em.fork();

        const repository = em.getRepository(Customer);
        await repository.findAll();
      },
      { async: true },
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
      { async: true },
    );

    await bench.run();

    console.log(`${bench.name} (${rounds} iterations, ${count.toLocaleString()} entities each)`);
    console.table(bench.table());

    await orm.close();
  }
}
