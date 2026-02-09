import '@dotenvx/dotenvx/config';

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

import MikroORMBenchmarkCommand from './mikro-orm/benchmark.js';
import PrismaBenchmarkCommand from './prisma/benchmark.js';
import TypeORMBenchmarkCommand from './typeorm/benchmark.js';

yargs(hideBin(process.argv))
  .alias('v', 'version')
  .alias('h', 'help')
  .recommendCommands()
  .showHelpOnFail(true)
  .strict()
  .command(new MikroORMBenchmarkCommand())
  .command(new TypeORMBenchmarkCommand())
  .command(new PrismaBenchmarkCommand())
  .parseAsync();
