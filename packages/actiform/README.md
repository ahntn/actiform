# actiform

[![npm version](https://img.shields.io/npm/v/actiform)](https://www.npmjs.com/package/actiform)
[![npm downloads](https://img.shields.io/npm/dw/actiform)](https://www.npmjs.com/package/actiform)
[![types](https://img.shields.io/npm/types/actiform)](https://www.npmjs.com/package/actiform)
[![CI](https://img.shields.io/github/actions/workflow/status/ahntn/actiform/ci.yml?branch=main&label=CI)](https://github.com/ahntn/actiform/actions/workflows/ci.yml)
[![licence](https://img.shields.io/npm/l/actiform)](https://github.com/ahntn/actiform/blob/main/LICENSE)
[![Sponsor](https://img.shields.io/github/sponsors/ahntn)](https://github.com/sponsors/ahntn)

A headless form engine built on XState, with one actor per field.

It is for large or dynamic React forms where a field's state should survive its component being
unmounted. The same engine runs without React.

The API may change while the version is 0.x.

[Storybook](https://ahntn.github.io/actiform/) · [Source](https://github.com/ahntn/actiform) ·
[Design](https://github.com/ahntn/actiform/blob/main/docs/DESIGN.md) ·
[Changelog](https://github.com/ahntn/actiform/blob/main/packages/actiform/CHANGELOG.md) ·
[Contributing](https://github.com/ahntn/actiform/blob/main/CONTRIBUTING.md)

[![Typing in one of 100 fields: the Note field's render counter climbs while its neighbour stays at 1.](https://raw.githubusercontent.com/ahntn/actiform/main/docs/large-form-demo.gif)](https://ahntn.github.io/actiform/?path=/story/forms-large-form--hundred-fields)

Typing in one of 100 fields, in the [large-form story](https://ahntn.github.io/actiform/?path=/story/forms-large-form--hundred-fields). Only that field re-renders. The counters are measured live in the browser. They are not benchmark results. [Try it](https://ahntn.github.io/actiform/?path=/story/forms-large-form--hundred-fields).

## Install

```bash
npm install actiform
```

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

## With Zod

```ts
import { field, object } from 'actiform';
import { zodValidator } from 'actiform/zod';
import { z } from 'zod';

export const login = object({
  email: field({ default: '', validate: zodValidator(z.email('Enter a valid email address.')) }),
});
```

Only the schema's verdict is used. Transforms do not change the value, so parse in `updater`.

## Definition

| Builder | Takes |
| --- | --- |
| `field(spec)` | `default`, and the options below |
| `object(shape, options?)` | Named children. Keys cannot contain a dot. |
| `array({ item, default? })` | One template for every row |

Objects and arrays also take `validate` and `validateAsync` for their composed value.

| Field option | Does |
| --- | --- |
| `validate`, `validateAsync` | Return an error message, or `undefined` |
| `validateOn` | `blur` (on by default), `change`, `mount` |
| `debounceMs` | Delay for `change`, 300 by default |
| `updater` | Preprocesses incoming values |
| `isEqual` | Compares values, `Object.is` by default |
| `dependsOn` | Absolute paths, or `path()` and `row()` for nearby fields |
| `react` | New value when a dependency changes, or `KEEP` |

### What validators receive

| Function | Arguments |
| --- | --- |
| Field `validate` | `value`, `{ defaultValue, dependencies }` |
| Field `validateAsync` | `value`, `{ defaultValue, dependencies, signal }` |
| Object or array `validate` | `value` |
| Object or array `validateAsync` | `value`, `{ signal }` |
| `updater` | The incoming value |
| `react` | Dependency values, current value |

`dependencies` follows the order of `dependsOn`. `signal` aborts when the check is replaced.

## Nodes and the form

- `createForm(definition)` returns the root node. `child()` and `getField(form, 'a.0.b')` get nodes.
- Every node has `send`, `getValue`, `getSnapshot`, `getFlags` and `subscribe`.
- Arrays have `rows`, `append`, `prepend`, `insert`, `remove`, `move`, `swap` and `replace`.
- `form.submit(handler)` resolves `'success'`, `'invalid'`, `'error'` or `'cancelled'`. Throw
  `SubmitError` in the handler to put server errors on fields.
- The form also has `cancel`, `submission`, `getSummary` and `destroy`.

### Events

| Send to | `type` |
| --- | --- |
| A field | `change`, `set`, `blur`, `validate`, `cancel`, `reset`, `hydrate`, `setError`, `clearError` |
| An object, array or form | `set`, `hydrate`, `reset`, `validate`, `setError`, `clearError` |

`change`, `set` and `hydrate` carry `value`, and `setError` carries `error`. `change` is user input.
`set` is a value from code and is validated at once. `hydrate` replaces the defaults without
validating.

A field's `getSnapshot().context` holds `inFlight`, `current` and `errors`.

### Submit

The handler receives the values and `{ signal }`. `submission.getSnapshot()` gives `status`
(`idle`, `validating`, `submitting`, `success` or `error`), `attempts`, `firstInvalidPath` and
`error`.

`createField(config)` makes a single field actor without a form.

## React hooks

| Hook | Gives |
| --- | --- |
| `useField(node)` | One field's state and `onChange`, `onBlur`, `setValue` |
| `useRows(array)` | Rows as `{ uid, node }` |
| `useNode(from, path)` | A node that may not exist yet |
| `useNodeState(node)` | Flags and errors of an object or array |
| `useValue(node)` | Composed value; re-renders on any change below |
| `useSubmission(form)`, `useSummary(form)` | Submit status; valid, dirty, checking |
| `useForm(definition)` | A form owned by one component |

`useForm` destroys its form on unmount, and also when `<Activity>` hides the tree. A form that must
outlive that belongs to your app: use `createForm`.

`useField`, `useNodeState`, `useValue`, `useSubmission` and `useSummary` also take a selector and an
optional equality function. `shallowEqual`, the default, is exported.

## Performance and limits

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

See the [full results](https://github.com/ahntn/actiform/blob/main/packages/actiform/bench/results/0.1.0.md) and the
[known limits](https://github.com/ahntn/actiform#known-limits).

## Support

actiform is free and MIT-licensed. If it is useful to you, please consider
[sponsoring on GitHub](https://github.com/sponsors/ahntn).

## Licence

MIT
