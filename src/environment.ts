import '@dotenvx/dotenvx/config';

export const env = {
  pg: {
    host: process.env.PGSQL_HOST,
    port: Number(process.env.PGSQL_PORT),
    user: process.env.PGSQL_USER,
    password: process.env.PGSQL_PASSWORD,
  },
};
