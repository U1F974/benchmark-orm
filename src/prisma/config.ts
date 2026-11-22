import { defineConfig } from 'prisma/config';

import { variables } from '../variables.js';

export default defineConfig({
  schema: './schema.prisma',
  datasource: {
    url: `postgresql://${variables.pg.user}:${variables.pg.password}@${variables.pg.host}:${variables.pg.port}/prisma_benchmark?schema=public`,
  },
});
