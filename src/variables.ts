import '@dotenvx/dotenvx/config';

import env from 'env-var';

export const variables = {
  pg: {
    host: env.get('PGSQL_HOST').required().asString(),
    port: env.get('PGSQL_PORT').required().asPortNumber(),
    user: env.get('PGSQL_USER').required().asString(),
    password: env.get('PGSQL_PASSWORD').required().asString(),
  },
};
