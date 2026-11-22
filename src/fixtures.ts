import { faker } from '@faker-js/faker';
import pg from 'pg';

import { variables } from './variables.js';

export type CustomerData = { email: string; firstName: string; lastName: string };

export type StoredCustomer = { id: string; level: number };

export function generateCustomers(count: number): CustomerData[] {
  return Array.from({ length: count }, () => ({
    email: faker.internet.email(),
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
  }));
}

/** Forces a full GC between iterations. Needs `node --expose-gc`, otherwise does nothing. */
export function collectGarbage(): void {
  globalThis.gc?.();
}

/**
 * Prepares the `customers` table with plain SQL over its own connection,
 * so every ORM starts each task from the same table state.
 */
export class CustomerTable {
  private constructor(private readonly client: pg.Client) {}

  static async connect(database: string): Promise<CustomerTable> {
    const client = new pg.Client({ ...variables.pg, database });
    await client.connect();

    return new CustomerTable(client);
  }

  /** Empties the table, inserts the given rows and refreshes statistics. Returns the inserted rows. */
  async reset(rows: CustomerData[] = []): Promise<StoredCustomer[]> {
    await this.client.query('TRUNCATE customers CASCADE');

    let stored: StoredCustomer[] = [];

    if (rows.length > 0) {
      const result = await this.client.query<StoredCustomer>(
        `INSERT INTO customers (first_name, last_name, email)
         SELECT * FROM unnest($1::varchar[], $2::varchar[], $3::varchar[])
         RETURNING id, level`,
        [rows.map((row) => row.firstName), rows.map((row) => row.lastName), rows.map((row) => row.email)],
      );
      stored = result.rows;
    }

    await this.client.query('VACUUM ANALYZE customers');

    return stored;
  }

  async close(): Promise<void> {
    await this.client.end();
  }
}

/**
 * tinybench hooks that keep data preparation out of the measured time.
 * - insert: empty table and freshly generated rows before every iteration;
 * - find: exactly `count` rows, inserted once before the task;
 * - update: exactly `count` fresh rows before every iteration.
 */
export function createFixtures(table: CustomerTable, count: number) {
  let rows: CustomerData[] = [];
  let stored: StoredCustomer[] = [];

  return {
    /** Rows prepared for the current insert iteration. */
    rows: () => rows,
    /** Rows already in the table for the current update iteration. */
    stored: () => stored,
    insert: {
      beforeEach: async () => {
        await table.reset();
        rows = generateCustomers(count);
        collectGarbage();
      },
    },
    find: {
      beforeAll: async () => {
        await table.reset(generateCustomers(count));
      },
      beforeEach: collectGarbage,
    },
    update: {
      beforeEach: async () => {
        stored = await table.reset(generateCustomers(count));
        collectGarbage();
      },
    },
  };
}
