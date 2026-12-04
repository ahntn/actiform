// Baseline for the milestone 4 benchmark: cost of creating fields, and the heap they hold.
// Run with `pnpm bench`, which builds first. Not for the README.
import { cpus } from 'node:os';

import { createField } from '../dist/index.mjs';

const FIELD_COUNT = 10_000;
const ROUNDS = 5;

const required = (value) => (value === '' ? 'Required' : undefined);

const CASES = {
  'no validator': () => ({ default: '' }),
  'sync validator': () => ({ default: '', validate: required }),
  'async + debounce': () => ({
    default: '',
    validate: required,
    validateAsync: async () => undefined,
    validateOn: { change: true },
    debounceMs: 300,
  }),
};

const heapUsed = () => {
  gc();
  return process.memoryUsage().heapUsed;
};

const measure = (makeConfig) => {
  const before = heapUsed();
  const start = performance.now();
  const fields = Array.from({ length: FIELD_COUNT }, () => createField(makeConfig()));
  const ms = performance.now() - start;
  const bytes = heapUsed() - before;
  // Used after the heap reading, which also keeps the actors alive until then.
  fields.forEach((field) => field.stop());
  return { ms, bytes };
};

const median = (numbers) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];

console.log(`Node ${process.version}, ${process.platform} ${process.arch}, ${cpus()[0].model}`);
console.log(`${FIELD_COUNT} fields, median of ${ROUNDS} rounds`);

for (const [name, makeConfig] of Object.entries(CASES)) {
  measure(makeConfig); // warm-up, discarded
  const rounds = Array.from({ length: ROUNDS }, () => measure(makeConfig));
  const ms = median(rounds.map((round) => round.ms));
  const bytes = median(rounds.map((round) => round.bytes));
  console.log(
    `${name.padEnd(18)} ${ms.toFixed(0).padStart(5)} ms  ${(bytes / 1e6).toFixed(1).padStart(6)} MB  ${(bytes / FIELD_COUNT / 1000).toFixed(1)} kB/field`,
  );
}
