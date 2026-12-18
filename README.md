# actiform

[![npm version](https://img.shields.io/npm/v/actiform)](https://www.npmjs.com/package/actiform)
[![npm downloads](https://img.shields.io/npm/dw/actiform)](https://www.npmjs.com/package/actiform)
[![types](https://img.shields.io/npm/types/actiform)](https://www.npmjs.com/package/actiform)
[![CI](https://img.shields.io/github/actions/workflow/status/ahntn/actiform/ci.yml?branch=main&label=CI)](https://github.com/ahntn/actiform/actions/workflows/ci.yml)
[![licence](https://img.shields.io/npm/l/actiform)](https://github.com/ahntn/actiform/blob/main/LICENSE)

A headless form engine built on [XState](https://stately.ai/docs), with React bindings. Every field
is its own actor, so a component subscribes only to the field it shows.

It is for large or dynamic React forms where a field's state should survive its component being
unmounted. The same engine runs without React.

The API may change while the version is 0.x.

[Storybook](https://ahntn.github.io/actiform/) · [Package](packages/actiform/README.md) ·
[Design](docs/DESIGN.md) · [MCP server](packages/actiform-mcp/README.md) · [Changelog](packages/actiform/CHANGELOG.md)

[![Typing in one of 100 fields: the Note field's render counter climbs while its neighbour stays at 1.](docs/large-form-demo.gif)](https://ahntn.github.io/actiform/?path=/story/forms-large-form--hundred-fields)

Typing in one of 100 fields, in the [large-form story](https://ahntn.github.io/actiform/?path=/story/forms-large-form--hundred-fields). Only that field re-renders. The counters are measured live in the browser. They are not benchmark results. [Try it](https://ahntn.github.io/actiform/?path=/story/forms-large-form--hundred-fields).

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

## Quick start

A field that validates when it loses focus, in React:

```tsx
import { field, object } from 'actiform';
import { useField, useForm } from 'actiform/react';

const form = object({
  name: field({ default: '', validate: (v) => (v === '' ? 'Enter a name.' : undefined) }),
});

export const NameForm = () => {
  const { value, error, onChange, onBlur } = useField(useForm(form).child('name'));
  return (
    <input
      value={value ?? ''}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onBlur={onBlur}
      aria-invalid={error !== undefined}
    />
  );
};
```

The full examples below add submit, nested rows and dependencies.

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

## Compared with other form libraries

This compares design, not speed. actiform has not been benchmarked against these libraries, so
there are no speed claims. Check each project's own docs for current details.

| | actiform | React Hook Form | TanStack Form |
| --- | --- | --- | --- |
| Frameworks | React 19 bindings; the core has none | React | React, Vue, Angular, Solid, Lit |
| Model | One XState actor per field, outside React | Mostly uncontrolled inputs, registered by ref | A store with per-field subscriptions |
| Subscribing | A hook per field; a component re-renders when its selection changes | `formState` reads and `useWatch`, or `subscribe` in recent versions | `form.Subscribe` and selectors |
| Value after its input unmounts | Kept; fields are never torn down on unmount | Kept by default (`shouldUnregister` is `false`) | Not checked |
| Maturity | 0.x, new, API may change | Widely used, stable | Widely used, newer than React Hook Form |

Choose React Hook Form or TanStack Form if you need a mature library, a framework other than
React, or a large community. Choose actiform only if a large or dynamic form, with state that
outlives its inputs and machine-readable state, matters more than that. It also has no field
visibility, multi-step flows or snapshot restore (see [Known limits](#known-limits)).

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

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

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

[Become a sponsor](https://github.com/sponsors/ahntn)

## Licence

[MIT](LICENSE)
