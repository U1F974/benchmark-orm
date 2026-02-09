import { defineConfig } from 'prisma/config';

import { env } from '../environment.js';

export default defineConfig({
  schema: './schema.prisma',
  datasource: {
    url: `postgresql://${env.pg.user}:${env.pg.password}@${env.pg.host}:${env.pg.port}/prisma_benchmark?schema=public`,
  },
});
