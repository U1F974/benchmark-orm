import '@dotenvx/dotenvx/config';

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

import DrizzleBenchmarkCommand from './drizzle/benchmark.js';
import MikroORMBenchmarkCommand from './mikro-orm/benchmark.js';
import PrismaBenchmarkCommand from './prisma/benchmark.js';
import TypeORMBenchmarkCommand from './typeorm/benchmark.js';

if (!globalThis.gc) {
  console.warn('Warning: GC is not exposed, results will be noisier. Run node with --expose-gc.');
}

yargs(hideBin(process.argv))
  .alias('v', 'version')
  .alias('h', 'help')
  .recommendCommands()
  .showHelpOnFail(true)
  .strict()
  .command(new MikroORMBenchmarkCommand())
  .command(new TypeORMBenchmarkCommand())
  .command(new PrismaBenchmarkCommand())
  .command(new DrizzleBenchmarkCommand())
  .parseAsync();
