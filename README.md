# Mikro-ORM, TypeORM, Prisma vs Drizzle benchmark (PostgreSQL)

Benchmark compares **Mikro-ORM**, **TypeORM**, **Prisma**, and **Drizzle** on the same workload over 10k `customers` rows: bulk insert, ORM-style insert, find, find+update, and update one row at a time.

---

## Methodology

- **Workload:** 10,000 entities per task (configurable: `-c`, `--count`).
- **Schema:** the same tables in every ORM (`customers`, `addresses`, `orders`, `products`, `order_products`), the tasks use `customers`. Entities are defined the way each ORM recommends: MikroORM with a plain class passed to `defineEntity({ class })`, TypeORM with decorators, Prisma in `schema.prisma`, Drizzle with `pgTable`.
- **Bench settings (tinybench):** `iterations: 30`, `warmupIterations: 2`, `warmup: true`. Each task runs at least 30 times after at least 2 warmup runs; tinybench also keeps running a task until it has 1 s of measured time (250 ms for warmup). Latency and throughput are averaged.
- **Data preparation is not measured.** It runs in tinybench `beforeAll` / `beforeEach` hooks over a separate `pg` connection with plain SQL, the same for every ORM (`src/fixtures.ts`):
  - insert tasks: before every iteration the `customers` table is truncated and fresh rows are generated with faker;
  - find tasks: the table holds exactly `count` rows, inserted once before the task;
  - find and update, update one by one: before every iteration the table is refilled with exactly `count` fresh rows. "Update one by one" gets the ids of these rows from the refill, so it measures only the updates.

  After every refill the table gets `VACUUM ANALYZE`. Every task starts from the same table state, and rows from previous runs never leak into the results.
- **GC:** a full garbage collection runs before every iteration, so one task's garbage is not collected during another task's measurement. This needs `node --expose-gc`; the `cli:js` and `cli:ts` scripts pass it.
- **Two groups of tasks:**
  - **Same work:** native bulk insert, find, update one by one. Every ORM sends the same kind and number of queries (see the table below), so the difference is the ORM's own overhead.
  - **Depends on batching:** ORM-style insert, find and update. These are written the way each ORM is normally used. A unit of work (MikroORM) batches the changes into a few queries, while Prisma and Drizzle send one query per row. These tasks compare query strategies more than ORM speed.

| Task               | Mikro-ORM                                               | TypeORM                                                 | Prisma                                                          | Drizzle                                                                 |
| ------------------ | ------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Native bulk insert | `em.insertMany(Customer, rows)`                         | `repository.insert(rows)`                               | `prisma.customer.createMany({ data })`                          | `db.insert(customers).values(rows)`                                     |
| ORM-style insert   | `em.create()` loop (persists on create), `em.flush()`   | `em.create(Customer, array)` + `em.save(customers)`     | `$transaction(array.map(() => prisma.customer.create(...)))`    | `db.transaction()` with one `tx.insert()` per row                       |
| Find               | `em.findAll(Customer, {})` / `repository.findAll({})`   | `em.find(Customer, {})` / `repository.find({})`         | `prisma.customer.findMany()`                                    | `db.select().from(customers)` / `db.query.customers.findMany()`         |
| Find and update    | `em.findAll()` -> mutate in memory -> `em.flush()`      | `em.find()` -> mutate in memory -> `em.save(customers)` | `findMany()` -> `$transaction(customers.map(c => update(...)))` | `select().limit()` -> `db.transaction()` with one `tx.update()` per row |
| Update one by one  | `em.transactional()` with one `em.nativeUpdate()` a row | `dataSource.transaction()` with one `em.update()` a row | `$transaction(rows.map(r => updateMany({ where: { id } })))`    | `db.transaction()` with one `tx.update()` per row                       |

### What each ORM actually sends

Counted by intercepting every query that goes through `pg`, at 10k rows. Every iteration of a task sends the same set of queries.

| Task (10k rows)    | Mikro-ORM                            | TypeORM                                                   | Prisma                                   | Drizzle                   |
| ------------------ | ------------------------------------ | --------------------------------------------------------- | ---------------------------------------- | ------------------------- |
| Native bulk insert | 1 INSERT                             | 1 INSERT                                                  | 2 INSERTs (split by the parameter limit) | 1 INSERT                  |
| Find               | 1 SELECT                             | 1 SELECT                                                  | 1 SELECT                                 | 1 SELECT                  |
| Update one by one  | 10,000 UPDATEs                       | 10,000 UPDATEs                                            | 10,000 UPDATEs                           | 10,000 UPDATEs            |
| ORM-style insert   | 34 INSERTs (`batchSize` 300)         | 1 INSERT                                                  | 10,000 INSERTs                           | 10,000 INSERTs            |
| Find and update    | 1 SELECT + 34 UPDATEs (`CASE WHEN`)  | 2 SELECTs (`save()` re-loads rows by id) + 10,000 UPDATEs | 1 SELECT + 10,000 UPDATEs                | 1 SELECT + 10,000 UPDATEs |
| Find result        | entity instances in the identity map | entity class instances                                    | plain objects                            | plain objects             |

- Multi-query tasks and Prisma's split bulk insert run inside one transaction.
- In "update one by one" every ORM sends the same statement, `UPDATE customers SET level, updated_at WHERE id`, without `RETURNING`. Prisma uses `updateMany` there because `update` always returns the row.
- In the other tasks the ORMs return different data: MikroORM and TypeORM inserts return the generated columns, Prisma `create` / `update` return the whole row, TypeORM `save()` updates return `updated_at`, Drizzle returns nothing.
- MikroORM puts the values into the SQL text, the other ORMs send them as bind parameters.
- Ids come from the database default `gen_random_uuid()` in every ORM. Prisma sets `updated_at` in JS (`@updatedAt`), MikroORM sets `created_at` in JS (`onCreate`).

---

## Running

Requires Node 25 (see `.nvmrc`) and Docker.

```sh
cp .env.example .env      # PostgreSQL connection settings
docker compose up -d      # PostgreSQL 16.3, creates one database per ORM
yarn                      # install dependencies
yarn prisma:generate      # generate the Prisma client (needs .env)
yarn drizzle:push         # create the Drizzle tables from src/drizzle/schema.ts
yarn build                # compile to dist/
```

Then run each benchmark:

```sh
yarn cli:js mikro-orm
yarn cli:js typeorm
yarn cli:js prisma
yarn cli:js drizzle
```

Options: `-c, --count` entities per iteration (default 10000), `-r, --rounds` iterations per task (default 30). Example: `yarn cli:js prisma -c 5000 -r 5`.

The databases are created by `docker/init.sql` only on the first start with an empty volume. If the container already existed before, create them manually or recreate the container with `docker compose down -v`.

Close the browser and other heavy programs before a run. The ORMs run one after another, so background load that changes over time makes them look faster or slower than they are.

---

## Machine and environment

- **CPU:** 12th Gen Intel(R) Core(TM) i7-1260P (16) @ 4.70 GHz
- **RAM:** 32 GiB DDR4-3200, 2 x 16 GiB, dual channel
- **OS:** Void Linux x86_64 (Linux 6.18.63_1), on AC power
- **Node:** v25.9.0
- **PostgreSQL:** postgres:16.3 (Docker 29.8.0, Docker Compose v5.5.1). The port is published through `docker-proxy`, which adds latency to every query. It is the same for every ORM, but it makes the tasks with 10,000 queries slower than they would be over a direct connection.
- **Libraries:** MikroORM 7.2.11, TypeORM 1.1.3, Prisma 7.10.1, Drizzle ORM 0.45.4, tinybench 6.2.4, pg 8.23.1

---

## Results

Run on 2026-11-22 with the default settings (`-c 10000 -r 30`), background programs closed (load average 0.18 at the start). Latency is per iteration, `+-` is the relative margin of error of the mean reported by tinybench.

### TypeORM

| Task                                              | Latency avg (ns)    | Latency med (ns)        | Throughput avg (ops/s) | Samples |
| ------------------------------------------------- | ------------------- | ----------------------- | ---------------------- | ------- |
| insert 10000 customers via Repository             | 206200278 +- 0.50%  | 206560928 +- 2279693    | 5 +- 0.50%             | 30      |
| save 10000 customers via EntityManager            | 270633650 +- 0.51%  | 270022686 +- 1731871    | 4 +- 0.50%             | 30      |
| find all customers via EntityManager              | 41731793 +- 1.92%   | 41494626 +- 1014553     | 24 +- 1.90%            | 30      |
| find customers via Repository                     | 41510983 +- 2.65%   | 40986958 +- 1687582     | 24 +- 2.61%            | 30      |
| find and update 10000 customers via EntityManager | 2726825851 +- 3.03% | 2677302546 +- 135363660 | 0 +- 2.85%             | 30      |
| update 10000 customers one by one                 | 930508585 +- 6.71%  | 864758294 +- 76574421   | 1 +- 5.79%             | 30      |

### MikroORM

| Task                                              | Latency avg (ns)    | Latency med (ns)       | Throughput avg (ops/s) | Samples |
| ------------------------------------------------- | ------------------- | ---------------------- | ---------------------- | ------- |
| insertMany 10000 customers via EntityManager      | 89590873 +- 0.90%   | 89468329 +- 1028125    | 11 +- 0.89%            | 30      |
| persist 10000 customers via EntityManager         | 245430246 +- 1.29%  | 245122624 +- 5798526   | 4 +- 1.27%             | 30      |
| find customers via EntityManager                  | 100627011 +- 2.46%  | 99827055 +- 4135648    | 10 +- 2.50%            | 30      |
| find all customers via Repository                 | 100563527 +- 2.31%  | 97968802 +- 3971611    | 10 +- 2.26%            | 30      |
| find and update 10000 customers via EntityManager | 359531667 +- 1.18%  | 359926013 +- 9229461   | 3 +- 1.19%             | 30      |
| update 10000 customers one by one                 | 1147643883 +- 6.02% | 1092384636 +- 86635617 | 1 +- 5.23%             | 30      |

### Prisma

| Task                                  | Latency avg (ns)    | Latency med (ns)       | Throughput avg (ops/s) | Samples |
| ------------------------------------- | ------------------- | ---------------------- | ---------------------- | ------- |
| createMany 10000 customers            | 685459548 +- 1.62%  | 688657390 +- 23160277  | 1 +- 1.65%             | 30      |
| create 10000 customers in transaction | 2204933355 +- 2.30% | 2153583709 +- 64182074 | 0 +- 2.17%             | 30      |
| find many customers                   | 49449758 +- 6.11%   | 51649965 +- 5842303    | 21 +- 6.45%            | 30      |
| find and update 10000 customers       | 1502300181 +- 3.52% | 1459409487 +- 77571347 | 1 +- 3.26%             | 30      |
| update 10000 customers one by one     | 1547788817 +- 2.60% | 1514713276 +- 49242472 | 1 +- 2.35%             | 30      |

### Drizzle

| Task                                  | Latency avg (ns)    | Latency med (ns)        | Throughput avg (ops/s) | Samples |
| ------------------------------------- | ------------------- | ----------------------- | ---------------------- | ------- |
| insert 10000 customers                | 288554609 +- 0.74%  | 287904117 +- 3248450    | 3 +- 0.72%             | 30      |
| insert 10000 customers in transaction | 957974571 +- 4.78%  | 928039158 +- 71376347   | 1 +- 4.44%             | 30      |
| find customers via select             | 28550746 +- 3.41%   | 28619031 +- 1578368     | 35 +- 3.57%            | 36      |
| find customers via query API          | 33532166 +- 2.18%   | 33176538 +- 1029020     | 30 +- 2.17%            | 30      |
| find and update 10000 customers       | 1023679487 +- 6.64% | 937923538 +- 59015943   | 1 +- 5.53%             | 30      |
| update 10000 customers one by one     | 1083623198 +- 6.55% | 1053178569 +- 171636628 | 1 +- 6.40%             | 30      |

---

## Summary

Averages in ms. Winner ratio is against the second-fastest ORM. For ORMs with two find variants, the average of both is shown.

### Same work: ORM overhead

| Task               | TypeORM | Mikro-ORM | Prisma   | Drizzle  | Winner          |
| ------------------ | ------- | --------- | -------- | -------- | --------------- |
| Native bulk insert | ~206 ms | ~90 ms    | ~685 ms  | ~289 ms  | Mikro-ORM ~2.3x |
| Find               | ~42 ms  | ~101 ms   | ~49 ms   | ~31 ms   | Drizzle ~1.3x   |
| Update one by one  | ~931 ms | ~1148 ms  | ~1548 ms | ~1084 ms | TypeORM ~1.2x   |

- Bulk insert: Prisma sends two INSERTs instead of one and sets `updated_at` in JS. Prisma is the slowest in every write task except "find and update", where TypeORM `save()` is slower, see [Why Prisma is slower](#why-prisma-is-slower).
- Find: MikroORM builds entities and registers them in the identity map, Prisma and Drizzle return plain objects.
- Update one by one: Drizzle and MikroORM differ by ~6%, which is within the margin of error.

### Depends on batching: unit of work vs one query per row

| Task             | TypeORM                   | Mikro-ORM            | Prisma                    | Drizzle                   | Winner          |
| ---------------- | ------------------------- | -------------------- | ------------------------- | ------------------------- | --------------- |
| ORM-style insert | ~271 ms (1 query)         | ~245 ms (34 queries) | ~2205 ms (10,000 queries) | ~958 ms (10,000 queries)  | Mikro-ORM ~1.1x |
| Find and update  | ~2727 ms (10,002 queries) | ~360 ms (35 queries) | ~1502 ms (10,001 queries) | ~1024 ms (10,001 queries) | Mikro-ORM ~2.8x |

- MikroORM wins here because its unit of work batches the changes. With the same SQL ("update one by one") it is slower than TypeORM and level with Drizzle.
- TypeORM is the fastest at single-row updates, but in "find and update" its `save()` takes ~2.7 s for the same 10,000 updates: it re-loads the rows, compares them and returns `updated_at` for every row.

---

## Why Prisma is slower

Prisma 7 is used the recommended way: driver adapter `@prisma/adapter-pg`, `prisma-client` generator with `compilerBuild = "fast"`, query plan cache on (the default), no logging or tracing. To check whether the gap comes from how Prisma is used here, the same work was measured layer by layer in a separate run: 10k rows, median of 7 runs, same machine. The absolute numbers differ a little from the results above.

| Work (10k rows)                                                | Time    |
| -------------------------------------------------------------- | ------- |
| plain `pg`: BEGIN, 10,000 UPDATEs, COMMIT                      | 667 ms  |
| Prisma interactive transaction, one `$executeRaw` per row      | 2088 ms |
| Prisma interactive transaction, one `updateMany` per row       | 2721 ms |
| Prisma `$transaction([...])` of `updateMany` (as in benchmark) | 2326 ms |
| plain `pg`: `SELECT * FROM customers`                          | 28 ms   |
| Prisma `$queryRaw` `SELECT * FROM customers`                   | 26 ms   |
| Prisma `findMany()`                                            | 38 ms   |
| plain `pg`: one `INSERT ... SELECT * FROM unnest(...)`         | 58 ms   |
| Prisma `createMany` (as in benchmark)                          | 667 ms  |
| Prisma `createMany` in two calls of 5k rows                    | 918 ms  |

- **Every query has a fixed cost.** Even raw SQL through `$executeRaw` is ~3x slower than plain `pg`, so most of the cost, ~0.14 ms per query, is in Prisma's execution layer (runtime, driver adapter, transaction handling), not in building the query. Building it with `updateMany` adds ~0.06 ms per query more. The batch `$transaction([...])` used in the benchmark is the fastest of the Prisma variants.
- **`createMany` is CPU-bound.** In a CPU profile only ~7.5% of the time is spent waiting for the database. About a third goes to the query compiler (WASM and its JS glue), ~18% to the Prisma runtime, most of the rest to GC and string decoding between JS and WASM. Prisma caches query plans, but the runtime explicitly excludes `createMany` and `createManyAndReturn` from the cache, so all 10k rows go through the compiler on every call. On top of that, 4 parameters per row (40k in total) exceed the bind parameter limit, so Prisma splits the insert into two statements inside a transaction.
- **Find is close to plain `pg`.** `findMany` costs ~10 ms more than the raw query for mapping 10k rows.
- **Ruled out:** `compilerBuild` (already `"fast"`), the query plan cache (on), logging and tracing (off), the older `pg` 8.18 inside `@prisma/adapter-pg` (2-3% of the profile).

The fast paths are outside the ORM API: a bulk insert through `$executeRaw` with `unnest` takes ~58 ms. Moving `updated_at` from `@updatedAt` to a database default would make `createMany` a single statement, but then every update has to set the column by hand.
