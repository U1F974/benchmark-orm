# Mikro-ORM, TypeORM vs Prisma benchmark (PostgreSQL)

Benchmark compares **Mikro-ORM**, **TypeORM**, and **Prisma** on the same workload: bulk insert, ORM-style insert, find, and find+update over 10k `customers` rows.

---

## Methodology

- **Workload:** 10,000 entities per task (configurable: `-c`, `--count`).
- **Bench settings (tinybench):** `iterations: 10`, `warmupIterations: 2`, `warmup: true`. Each task runs 10 times after 2 warmup runs; latency and throughput are averaged.
- **Run:** `yarn cli:js mikro-orm`, `yarn cli:js typeorm`, `yarn cli:js prisma` (or `-c 5000 -r 5` for 5k entities, 5 iterations). For Prisma, run `yarn` then `yarn prisma:generate` and.

| Task               | Mikro-ORM                                              | TypeORM                                                 | Prisma                                                          |
| ------------------ | ------------------------------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------- |
| Native bulk insert | `em.insertMany(Customer, rows)`                        | `repository.insert(rows)`                               | `prisma.customer.createMany({ data })`                          |
| ORM-style insert   | `em.create()` + `em.persist()` loop, then `em.flush()` | `em.create(Customer, array)` + `em.save(customers)`     | `$transaction(array.map(() => prisma.customer.create(...)))`    |
| Find               | `em.findAll(Customer, {})` / `repository.findAll({})`  | `em.find(Customer, {})` / `repository.find({})`         | `prisma.customer.findMany()`                                    |
| Find and update    | `em.findAll()` -> mutate in memory -> `em.flush()`     | `em.find()` -> mutate in memory -> `em.save(customers)` | `findMany()` -> `$transaction(customers.map(c => update(...)))` |

---

## Machine and environment

- **CPU:** 12th Gen Intel(R) Core(TM) i7-1260P (16) @ 4.70 GHz
- **RAM:** 32 GiB single channel
- **OS:** Arch Linux x86_64 (Linux 6.18.7-arch1-1)
- **Node:** v25.3.0
- **PostgreSQL:** postgres:16.3 (Docker 29.2.1, build a5c7197d72; Docker Compose 5.0.2)

---

## Results

### TypeORM

| Task                                              | Latency avg (ns)     | Latency med (ns)        | Throughput avg (ops/s) | Samples |
| ------------------------------------------------- | -------------------- | ----------------------- | ---------------------- | ------- |
| insert 10000 customers via Repository             | 370714618 +- 34.48%  | 260134672 +- 7387802    | 3 +- 24.71%            | 10      |
| save 10000 customers via EntityManager            | 448833165 +- 31.64%  | 332693427 +- 33708629   | 3 +- 24.22%            | 10      |
| find all customers via EntityManager              | 2364537508 +- 27.60% | 1930418416 +- 353443606 | 0 +- 23.24%            | 10      |
| find customers via Repository                     | 2101189031 +- 23.90% | 1614781131 +- 59475881  | 1 +- 20.42%            | 10      |
| find and update 10000 customers via EntityManager | 3523499385 +- 22.40% | 3586994699 +- 841244294 | 0 +- 24.62%            | 10      |

### MikroORM

| Task                                              | Latency avg (ns)     | Latency med (ns)        | Throughput avg (ops/s) | Samples |
| ------------------------------------------------- | -------------------- | ----------------------- | ---------------------- | ------- |
| insertMany 10000 customers via EntityManager      | 116997178 +- 2.80%   | 115515194 +- 1793656    | 9 +- 2.69%             | 10      |
| persist 10000 customers via EntityManager         | 269844034 +- 1.47%   | 269947408 +- 3269595    | 4 +- 1.44%             | 10      |
| find customers via EntityManager                  | 2668399000 +- 23.89% | 2218199146 +- 89436721  | 0 +- 17.12%            | 10      |
| find all customers via Repository                 | 2885449875 +- 22.65% | 2484783901 +- 381467062 | 0 +- 19.31%            | 10      |
| find and update 10000 customers via EntityManager | 652625825 +- 26.10%  | 783599132 +- 103304933  | 2 +- 33.36%            | 10      |

### Prisma

| Task                                  | Latency avg (ns)     | Latency med (ns)        | Throughput avg (ops/s) | Samples |
| ------------------------------------- | -------------------- | ----------------------- | ---------------------- | ------- |
| createMany 10000 customers            | 549021199 +- 3.72%   | 540488198 +- 6163547    | 2 +- 3.46%             | 10      |
| create 10000 customers in transaction | 2651457962 +- 25.05% | 2217480947 +- 514158425 | 0 +- 22.68%            | 10      |
| find many customers                   | 760911540 +- 21.34%  | 675990103 +- 34802967   | 1 +- 13.10%            | 10      |
| find and update 10000 customers       | 2525072178 +- 32.57% | 1921023206 +- 271137307 | 0 +- 23.34%            | 10      |

---

## Summary

| Task               | TypeORM (avg) | Mikro-ORM (avg) | Prisma (avg) | Winner          |
| ------------------ | ------------- | --------------- | ------------ | --------------- |
| Native bulk insert | ~371 ms       | ~117 ms         | ~549 ms      | Mikro-ORM ~2×   |
| ORM-style insert   | ~449 ms       | ~270 ms         | ~2651 ms     | Mikro-ORM ~2×   |
| Find               | ~2233 ms      | ~2778 ms        | ~761 ms      | Prisma ~2.9×    |
| Find and update    | ~3523 ms      | ~653 ms         | ~2525 ms     | Mikro-ORM ~3.8× |
