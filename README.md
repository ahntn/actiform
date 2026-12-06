# actiform

[![CI](https://github.com/ahntn/actiform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ahntn/actiform/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](https://github.com/ahntn/actiform/blob/main/LICENSE)
[![Sponsor](https://img.shields.io/github/sponsors/ahntn)](https://github.com/sponsors/ahntn)

A headless form engine built on [XState](https://stately.ai/docs), with React bindings. Every field
is its own actor, so a component subscribes only to the field it shows.

It is for large or dynamic React forms where a field's state should survive its component being
unmounted. The same engine runs without React.

The API may change while the version is 0.x.

[Storybook](https://ahntn.github.io/actiform/) · [Package](packages/actiform/README.md) ·
[Design](docs/DESIGN.md) · [Changelog](packages/actiform/CHANGELOG.md)

```bash
npm install actiform
```

Add `react` for `actiform/react`, and `zod` for `actiform/zod`.

| Import | Needs |
| --- | --- |
| `actiform` | Node 22.18 or later, or a browser. No React. |
| `actiform/react` | React 19 (optional peer) |
| `actiform/zod` | Zod 4 (optional peer) |

TypeScript needs `moduleResolution` set to `node16`, `nodenext` or `bundler`.

## Without React

```ts
import { array, createForm, field, getField, object, SubmitError } from 'actiform';

const required = (value: string) => (value === '' ? 'Required' : undefined);
const toNumber = (incoming: unknown) => Number(incoming);

export const form = createForm(
  object({
    customer: field({ default: '', validate: required }),
    lines: array({
      item: object({
        qty: field({ default: 1, updater: toNumber }),
        price: field({ default: 0, updater: toNumber }),
        total: field({
          default: 0,
          dependsOn: ({ path }) => [path<number>('qty'), path<number>('price')],
          react: ([qty, price]) => qty * price,
        }),
      }),
      default: [{}],
    }),
  }),
);

// What the input shows, then validation.
form.child('customer').send({ type: 'change', value: 'Ada' });
form.child('customer').send({ type: 'blur' });

// A value set by code is validated at once.
getField(form, 'lines.0.price')?.send({ type: 'set', value: '4' });

export const result = await form.submit((values) => {
  if (values.customer === 'nobody') {
    throw new SubmitError({ fields: { customer: 'Unknown customer' } });
  }
});
```

## With React

```tsx
import { field, object, type FieldNode } from 'actiform';
import { useField, useForm, useSubmission } from 'actiform/react';

const signUp = object({
  name: field({
    default: '',
    validate: (value) => (value === '' ? 'Enter a name.' : undefined),
  }),
});

const TextInput = ({ label, node }: { label: string; node: FieldNode<string> }) => {
  const { value, error, isTouched, onChange, onBlur } = useField(node);
  return (
    <label>
      {label}
      <input
        value={value ?? ''}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onBlur={onBlur}
      />
      {isTouched && error !== undefined && <span role="alert">{error}</span>}
    </label>
  );
};

export const SignUpForm = () => {
  const form = useForm(signUp);
  const status = useSubmission(form, (submission) => submission.status);
  const isLocked = status === 'validating' || status === 'submitting';
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit((values) => {
          console.log(values.name);
        });
      }}
    >
      <fieldset disabled={isLocked}>
        <TextInput label="Name" node={form.child('name')} />
      </fieldset>
      <button type="submit">Sign up</button>
    </form>
  );
};
```

## How it works

- A definition is a tree of `field()`, `object()` and `array()`. Each node is one actor, held
  outside React, so unmounting a component loses nothing.
- A field has three values: the **default** (for dirty and reset), the **in-flight** value the input
  shows, and the **current** value, which last passed validation. Parents, dependents and submit read
  the current one.
- Fields are created on first access. Fields with a reaction are created with the form or their row.
- Objects and arrays keep counters, not copies of their children's values.

## Performance

From `pnpm bench:react` on an Apple M4 Pro laptop (48 GB, Node 24.22.2, React 19.3.1), in jsdom,
so these are script costs with no layout or paint. Medians, in milliseconds:

| Case | 1,000 fields | 5,000 fields | 25,000 fields |
| --- | --- | --- | --- |
| Keystroke (one input renders) | 0.10 | 0.10 | 0.36 |
| Create and mount | 33 | 129 | 623 |
| Swap two rows | 1.2 | 23 | 880 |
| Submit, valid (every input renders twice) | 51 | 269 | 1,451 |

One input renders per keystroke at every size. The keystroke time is the same from 1,000 to 5,000
fields and about 3.6 times higher at 25,000, where the heap is 329 MB; the cause is not known.
Mount, row operations and submit grow with size.

Full results and conditions: [`bench/results/0.1.0.md`](packages/actiform/bench/results/0.1.0.md).

## Known limits

- Submit renders each field with an async validator twice.
- Removing a row from a large array has an O(n²) step.
- A cancelled object or array check leaves no unchecked mark, so the node can look valid until the
  next commit or submit.
- A dependency update already queued when `cancel` is called still runs.
- Snapshots are serialisable, but restoring one is not supported.
- Editor responsiveness with very large definitions has not been measured.
- The example forms have had no screen reader testing, and the automated axe checks run in light
  mode only.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Support

actiform is free and MIT-licensed. If it is useful to you, please consider
[sponsoring on GitHub](https://github.com/sponsors/ahntn).

### Sponsors

<a href="https://gambasoft.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/sponsors/gambasoft-horizontal-light.svg">
    <img src="docs/sponsors/gambasoft-horizontal-dark.svg" alt="Gambasoft" width="140">
  </picture>
</a>

Your logo could be here. [Become a sponsor](https://github.com/sponsors/ahntn).

## Licence

[MIT](LICENSE)
