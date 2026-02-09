import { faker } from '@faker-js/faker';
import { PrismaPg } from '@prisma/adapter-pg';
import { Bench } from 'tinybench';
import type { ArgumentsCamelCase, Argv, CommandModule } from 'yargs';

import { env } from '../environment.js';
import { PrismaClient } from './generated/client.js';
import { migration } from './migration.js';

export default class BenchmarkCommand implements CommandModule {
  command = 'prisma';
  describe = 'Prisma benchmark';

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
    const prisma = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: `postgresql://${env.pg.user}:${env.pg.password}@${env.pg.host}:${env.pg.port}/prisma_benchmark?schema=public`,
      }),
    });

    const count = args.count as number;
    const rounds = args.rounds as number;

    await migration(prisma);

    const bench = new Bench({ name: 'Prisma', iterations: rounds, warmupIterations: 2, warmup: true });

    // Native bulk insert (one INSERT with N rows).
    bench.add(
      `createMany ${count} customers`,
      async () => {
        await prisma.customer.createMany({
          data: Array.from({ length: count }, () => ({
            email: faker.internet.email(),
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
          })),
        });
      },
      { async: true },
    );

    // ORM-style: N creates in one transaction (like persist + flush).
    bench.add(
      `create ${count} customers in transaction`,
      async () => {
        await prisma.$transaction(
          Array.from({ length: count }, () =>
            prisma.customer.create({
              data: {
                email: faker.internet.email(),
                firstName: faker.person.firstName(),
                lastName: faker.person.lastName(),
              },
            }),
          ),
        );
      },
      { async: true },
    );

    bench.add(
      `find many customers`,
      async () => {
        await prisma.customer.findMany();
      },
      { async: true },
    );

    // Find all → mutate in memory → update each in transaction (analogous to flush/save).
    bench.add(
      `find and update ${count} customers`,
      async () => {
        const customers = await prisma.customer.findMany({ take: count });

        await prisma.$transaction(
          customers.map((c: { id: string; level: number }) =>
            prisma.customer.update({ where: { id: c.id }, data: { level: c.level++ } }),
          ),
        );
      },
      { async: true },
    );

    await bench.run();

    console.log(`${bench.name} (${rounds} iterations, ${count.toLocaleString()} entities each)`);
    console.table(bench.table());

    await prisma.$disconnect();
  }
}
