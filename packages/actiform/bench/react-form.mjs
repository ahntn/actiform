// The React bindings on a nested form: array rows of five fields, 1,000, 5,000 and 25,000 fields.
// Run with `pnpm bench:react`, which builds first. jsdom does no layout or paint, so
// these are script costs, not what a browser user waits for.
import { createRequire } from 'node:module';
import { cpus, release, totalmem } from 'node:os';

import { JSDOM } from 'jsdom';

process.env.NODE_ENV = 'production';
const { window } = new JSDOM('<!doctype html><body></body>');
Object.assign(globalThis, { window, document: window.document });

const { createElement: h, memo } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { array, createForm, field, object } = await import('../dist/index.mjs');
const { useField, useRows } = await import('../dist/react.mjs');

const ROW_COUNTS = [200, 1000, 5000];
const CHAINS = [10, 100];
const MOUNT_ROUNDS = 5;
const REPEATS = 20;

const required = (value) => (value === '' ? 'Required' : undefined);
// Resolves at once: the numbers are the machine's cost, not a server's.
const checked = (config) =>
  field({
    validate: required,
    validateAsync: async () => undefined,
    validateOn: { change: true },
    debounceMs: 300,
    ...config,
  });

const row = object({
  name: checked({ default: 'x' }),
  qty: checked({ default: 1 }),
  price: checked({ default: 2 }),
  total: checked({
    default: 2,
    dependsOn: ({ path }) => [path('qty'), path('price')],
    react: ([qty, price]) => qty * price,
  }),
  meta: object({ note: checked({ default: 'n' }) }),
});

// f1 follows f0, f2 follows f1, and so on.
const chain = (length) =>
  object(
    Object.fromEntries(
      Array.from({ length: length + 1 }, (_, i) => [
        `f${i}`,
        i === 0
          ? field({ default: 0 })
          : field({
              default: i,
              dependsOn: [`chain${length}.f${i - 1}`],
              react: ([previous]) => previous + 1,
            }),
      ]),
    ),
  );

const definition = (rows) =>
  object({
    items: array({ item: row, default: Array.from({ length: rows }, () => ({})) }),
    ...Object.fromEntries(CHAINS.map((length) => [`chain${length}`, chain(length)])),
  });

let renders = 0;
const Input = memo(({ node }) => {
  renders += 1;
  const { value, error, onChange, onBlur } = useField(node);
  return h('input', {
    value: String(value),
    'aria-invalid': error !== undefined,
    onChange: (event) => onChange(event.target.value),
    onBlur,
  });
});
const Row = memo(({ node }) =>
  h(
    'div',
    null,
    ['name', 'qty', 'price', 'total'].map((key) => h(Input, { key, node: node.child(key) })),
    h(Input, { node: node.child('meta').child('note') }),
  ),
);
const App = ({ form }) => [
  h(
    'section',
    { key: 'rows' },
    useRows(form.child('items')).map(({ uid, node }) => h(Row, { key: uid, node })),
  ),
  ...CHAINS.map((length) =>
    h(Input, { key: length, node: form.child(`chain${length}`).child(`f${length}`) }),
  ),
];

// Not setTimeout(0), which waits a millisecond and would swamp the small cases.
const nextTask = () => new Promise((resolve) => setImmediate(resolve));

/** Until nothing is queued or checking, and React has committed. */
const settle = async (form) => {
  do {
    await nextTask();
  } while (form.getSummary().isChecking);
  flushSync(() => {});
};

const mount = async (rows) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const start = performance.now();
  const form = createForm(definition(rows));
  flushSync(() => root.render(h(App, { form })));
  await settle(form);
  const ms = performance.now() - start;
  const unmount = () => {
    flushSync(() => root.unmount());
    form.destroy();
  };
  return { form, ms, unmount };
};

const median = (numbers) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];

const heapUsed = () => {
  gc();
  return process.memoryUsage().heapUsed;
};

const report = (name, times, rendered) => {
  const [low, high] = [Math.min(...times), Math.max(...times)];
  console.log(
    `| ${name} | ${median(times).toFixed(2)} | ${low.toFixed(2)} to ${high.toFixed(2)} | ${rendered} |`,
  );
};

/** Times one operation repeatedly. `before` and `after` are not timed. */
const measure = async (form, name, { run, before, after }) => {
  const times = [];
  const counts = [];
  // The first two rounds warm up and are dropped.
  for (let i = -2; i < REPEATS; i += 1) {
    await before?.(i);
    await settle(form);
    renders = 0;
    const start = performance.now();
    await run(i);
    await settle(form);
    const ms = performance.now() - start;
    if (i >= 0) {
      times.push(ms);
      counts.push(renders);
    }
    await after?.(i);
    await settle(form);
  }
  report(name, times, median(counts));
};

const operations = async (form, rows) => {
  const items = form.child('items');
  const name = items.child(Math.floor(rows / 2)).child('name');
  const send = (node, event) => flushSync(() => node.send(event));

  await measure(form, 'keystroke', {
    run: (i) => send(name, { type: 'change', value: `typed ${i}` }),
  });
  await measure(form, 'blur: sync and async check, commit', {
    before: (i) => send(name, { type: 'change', value: `blurred ${i}` }),
    run: () => send(name, { type: 'blur' }),
  });

  const places = { start: 0, middle: Math.floor(rows / 2), end: rows - 1 };
  for (const [place, index] of Object.entries(places)) {
    let added;
    await measure(form, `insert row at ${place}`, {
      run: () => flushSync(() => (added = items.insert(index))),
      after: () => flushSync(() => items.remove(added.uid)),
    });
    await measure(form, `remove row at ${place}`, {
      run: () => flushSync(() => items.remove(items.rows()[index].uid)),
      after: () => flushSync(() => items.insert(index)),
    });
  }
  await measure(form, 'move last row to start', {
    run: () => flushSync(() => items.move(rows - 1, 0)),
  });
  await measure(form, 'swap two rows', { run: () => flushSync(() => items.swap(1, rows - 2)) });

  for (const length of CHAINS) {
    const first = form.child(`chain${length}`).child('f0');
    const last = form.child(`chain${length}`).child(`f${length}`);
    await measure(form, `chain of ${length} dependents`, {
      run: async (i) => {
        send(first, { type: 'set', value: 1000 + i });
        while (last.getValue() !== 1000 + i + length) {
          await nextTask();
        }
      },
    });
  }

  const submit = async (expected) => {
    const result = await form.submit(() => undefined);
    if (result !== expected) {
      throw new Error(`Submit gave ${result}, not ${expected}.`);
    }
  };
  await measure(form, 'submit, valid', { run: () => submit('success') });
  const target = items.child(0).child('name');
  send(target, { type: 'set', value: '' });
  await measure(form, 'submit, one field invalid', { run: () => submit('invalid') });
};

const version = (name) => createRequire(import.meta.url)(`${name}/package.json`).version;
console.log(
  `${cpus()[0].model}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ` +
    `${process.platform} ${release()}`,
);
console.log(
  `Node ${process.version}, React ${version('react')} (production), XState ${version('xstate')}, jsdom ${version('jsdom')}`,
);

for (const rows of ROW_COUNTS) {
  (await mount(rows)).unmount(); // warm-up
  const mounts = [];
  const heaps = [];
  for (let i = 0; i < MOUNT_ROUNDS; i += 1) {
    const before = heapUsed();
    const mounted = await mount(rows);
    mounts.push(mounted.ms);
    heaps.push(heapUsed() - before);
    mounted.unmount();
  }
  const mounted = await mount(rows);
  console.log(`\n${rows * 5} fields in ${rows} rows, plus ${CHAINS.join(' and ')} chain fields`);
  console.log(`Heap after mount, form and DOM: ${(median(heaps) / 1e6).toFixed(1)} MB`);
  console.log('\n| Case | Median (ms) | Range (ms) | Input renders |\n| --- | --- | --- | --- |');
  report('create and mount', mounts, rows * 5 + CHAINS.length);
  await operations(mounted.form, rows);
  mounted.unmount();
}
