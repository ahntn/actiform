// Compile-time cost of a large definition. Run with `pnpm bench:types`.
// Generates TypeScript against the built declarations and runs tsc on it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROUNDS = 5;
const SECTIONS = 20;
const FIELDS_PER_SECTION = 50;
const directory = fileURLToPath(new URL('./.type-cost/', import.meta.url));
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');

const range = (length) => Array.from({ length }, (_, index) => index);
const fieldLine = (index) =>
  index % 3 === 0 ? `f${index}: field({ default: 0 }),` : `f${index}: field({ default: '' }),`;
const fields = (count) => range(count).map(fieldLine).join('\n');
const sections = (wrap) =>
  range(SECTIONS)
    .map((s) => `s${s}: ${wrap},`)
    .join('\n');
const header = `import { array, createForm, field, getField, object } from '../../dist/index.mjs';\n`;

// 20 objects of 50 fields.
const nested = `const form = createForm(object({${sections(`object({${fields(FIELDS_PER_SECTION)}})`)}}));
export const value = form.getValue();
`;
// One getField call per declared field.
const paths = range(SECTIONS)
  .flatMap((s) =>
    range(FIELDS_PER_SECTION).map(
      (f) => `export const p${s}_${f} = getField(form, 's${s}.f${f}');`,
    ),
  )
  .join('\n');

const CASES = {
  'import only': '',
  'nested 20 x 50': nested,
  'nested + 1000 getField': nested + paths,
  'flat 1000 keys': `const form = createForm(object({${fields(1000)}}));
export const value = form.getValue();
`,
  '20 arrays of 50-field rows': `const form = createForm(object({${sections(
    `array({ item: object({${fields(FIELDS_PER_SECTION)}}) })`,
  )}}));
export const value = form.getValue();
export const cell = getField(form, 's19.0.f49');
`,
  '1000 fields, 200 reactions': `const form = createForm(object({${sections(
    `object({${fields(40)}
${range(10)
  .map(
    (r) =>
      `r${r}: field({ default: 0, dependsOn: ({ path }) => [path<number>('f0')], react: ([n]) => n }),`,
  )
  .join('\n')}})`,
  )}}));
export const value = form.getValue();
`,
  // What a library exporting its form would hit: the whole type has to be written out.
  'exported form, declarations': `export const form = createForm(object({${sections(
    `object({${fields(FIELDS_PER_SECTION)}})`,
  )}}));
`,
};

const compile = (isDeclaration) => {
  const flags = [
    '--strict',
    '--target',
    'es2022',
    '--module',
    'esnext',
    '--moduleResolution',
    'bundler',
    '--skipLibCheck',
    '--ignoreConfig',
    '--extendedDiagnostics',
    ...(isDeclaration
      ? ['--declaration', '--emitDeclarationOnly', '--outDir', `${directory}out`]
      : ['--noEmit']),
  ];
  try {
    return { output: execFileSync(process.execPath, [tsc, ...flags, `${directory}case.ts`]) };
  } catch (error) {
    return { output: error.stdout, hasFailed: true };
  }
};

const read = (output, label) => {
  const match = new RegExp(`^${label}:\\s+([\\d.]+)`, 'm').exec(output);
  return match ? Number(match[1]) : 0;
};
const median = (numbers) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];

console.log(`Node ${process.version}, ${process.platform} ${process.arch}, ${cpus()[0].model}`);
console.log(
  `TypeScript ${createRequire(import.meta.url)('typescript').version}, median of ${ROUNDS}`,
);

mkdirSync(directory, { recursive: true });
for (const [name, body] of Object.entries(CASES)) {
  writeFileSync(`${directory}case.ts`, header + body);
  const runs = range(ROUNDS).map(() => compile(name.endsWith('declarations')));
  const outputs = runs.map((run) => String(run.output));
  const failure = runs[0].hasFailed ? outputs[0].match(/error TS\d+.*/)?.[0] : undefined;
  console.log(
    `${name.padEnd(28)} check ${median(outputs.map((o) => read(o, 'Check time'))).toFixed(2)} s` +
      `  total ${median(outputs.map((o) => read(o, 'Total time'))).toFixed(2)} s` +
      `  ${(read(outputs[0], 'Memory used') / 1000).toFixed(0)} MB` +
      `  ${read(outputs[0], 'Instantiations')} instantiations` +
      (failure ? `\n    FAILED ${failure.slice(0, 160)}` : ''),
  );
}
rmSync(directory, { recursive: true, force: true });
