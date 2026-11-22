import type { Argv } from 'yargs';

export function benchmarkOptions(args: Argv) {
  return args
    .option('count', {
      alias: 'c',
      type: 'number',
      desc: 'Number of entities per benchmark iteration',
      default: 10_000,
    })
    .option('rounds', {
      alias: 'r',
      type: 'number',
      desc: 'Number of benchmark iterations (runs) per task',
      default: 30,
    });
}

export type BenchmarkArgs = { count: number; rounds: number };
