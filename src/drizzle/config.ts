import { defineConfig } from 'drizzle-kit';

import { variables } from '../variables.js';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/drizzle/schema.ts',
  dbCredentials: {
    host: variables.pg.host,
    port: variables.pg.port,
    user: variables.pg.user,
    password: variables.pg.password,
    database: 'drizzle_benchmark',
    ssl: false,
  },
});
