# Form engine design spec (draft 1)

Dec 3, 2026 · @Anh

A headless form engine where every field is its own XState actor, built so that typing in one field of a large nested form costs the same as in a small one.

## Purpose and scope

This library targets large, dynamic React forms, where common form libraries either re-render too much or lose field state when components remount. Each field's state lives in its own actor outside React, and a component subscribes only to the field it shows.

It is a public library under the MIT licence. The README makes no claims of users or production use that do not exist. Any performance number will come from a benchmark in this repo, reported with the machine used. The package is named `actiform`.

**In version 1**

- Field, object and array machines, nested to any depth
- Declared dependencies between fields
- A form root with a submit lifecycle
- React bindings
- An optional Zod validator adapter as a sub-export

**Out of scope**

- Multi-step flows (deferred, and the design leaves room for them)
- An MCP server in this package (it lives in `packages/actiform-mcp`; state stays serialisable)
- Loading form definitions from a server (the app's job)
- Showing or hiding fields (a rendering matter)
- A visual form builder and any UI component library

## Model

A form is a tree of actors: every node is a field, an object or an array, and the definition decides which.

| Kind | Holds | Value |
| --- | --- | --- |
| Field | One value, such as a string, number or boolean, or an object treated as a single unit | Its own |
| Object | Named children of any kind | Built on demand from its children |
| Array | Rows of one repeated template, each with a uid | Built on demand from its rows |

The form root is an object with a submit lifecycle added.

**Three values per field**

| Value | Meaning |
| --- | --- |
| Default | The baseline that `dirty` and `reset` compare against. `hydrate` replaces it. |
| In-flight | What the user typed. The input shows this value. Nothing is validated while it is changing. |
| Current | The last value that passed validation. Dependents, parents and submit read this. |

**Rules that hold everywhere**

- Paths are dotted, and absolute unless declared with `path()` or `row()`, such as `items.2.qty`. An index is resolved to an actor when you call or link, and links are then held by actor, so reordering rows never breaks them.
- The form lives outside component lifecycles. A field counts for as long as its actor exists, and only an explicit remove deletes it.
- Objects and arrays hold counters (invalid, checking, dirty, touched, pending), not copies of child values, so a keystroke costs the parent O(1).

## Field machine

The base field machine is one shared XState definition, with per-field behaviour supplied by config. It has two parallel regions: `touch` (untouched, touched) and `validity` (settled, waiting, checking).

**Events**

| Event | Meaning |
| --- | --- |
| `change` | User input. Updates the in-flight value. |
| `set` | Code sets a value. It validates immediately, with no debounce. |
| `blur` | Marks the field touched and may trigger validation. |
| `validate` | Forces validation. Submit uses it. |
| `reset` / `hydrate` | Restore the default, or replace default and current together. Neither validates. |
| `setError` / `clearError` | Errors from outside, such as a server response. |
| `dependency.changed` / `dependency.removed` | Sent by the form when a declared dependency changes or disappears. |
| `cancel` | Aborts a running check and leaves the value unchecked, so blur or submit runs it again. |
| `mount` | Sent once, when the actor first starts. |

**When validation runs**

| Trigger | Behaviour |
| --- | --- |
| On change | After the debounce ends |
| On blur | Immediately, and it flushes any debounce |
| On mount | Once, when the actor starts |
| Dependency change | Only if the field has been validated before and has no unchecked edit |
| Submit or `validate` | Always |

**Rules**

- Validation only ever looks at the in-flight value, and never while it is still changing.
- If it passes the sync and then the async validators, the in-flight value becomes current. If it fails, current keeps its last good value and the error belongs to the in-flight one.
- A new keystroke cancels a running check, and a result for an old value is dropped.
- Debounce belongs to the on-change mode only.
- `dirty` compares the in-flight value with the default, using the comparer.
- Errors are stored by source (sync, async, external, and updater, comparer or reaction for a user function that threw). External errors clear when the user edits the field, when `set` or a reaction changes the value, or when the form accepts a new submit.
- Sync and async errors from the previous value stay until the next check starts, to avoid flicker.
- A throwing user function never stops the actor. Its message is stored and current does not move until the function next succeeds. A throwing updater leaves the raw input in-flight; on `hydrate` it leaves all three values unchanged.
- The updater also runs on `hydrate`, so it must accept its own output. The default value does not pass through it.
- Snapshots are serialisable, but restoring one is not supported: it would not reconnect the field's config.
- While the form is validating or submitting, the field ignores `change`, `set`, `blur`, `reset`, `hydrate` and `cancel`. `validate`, `setError` and `clearError` still work. It reads a shared lock flag, so locking is O(1).
- The initial current value is the default, trusted without validation.

**Functions the user provides**

| Function | Job | Default |
| --- | --- | --- |
| Updater | Preprocesses incoming values, such as parsing or trimming | Identity |
| Comparer | Decides whether two values are equal, for `dirty` and for skipping revalidation. The new value is still stored. | `Object.is` |
| Validator | Returns an error for a value. It receives the default and the dependency values, and an abort signal for async. | None |
| Dependency reaction | Returns the field's new value when a dependency changes, or `KEEP` | None |

These live in the field's config, not in its state, so snapshots stay serialisable and one machine definition serves every field.

### Implementation notes

- **Config sits in a `WeakMap` keyed by actor.** Functions passed as XState input or context would end up in snapshots. The async validator child receives only values and the field's actor ref.
- **Mode flags sit in context.** XState guards and delays do not receive the actor, so they cannot read the side table.
- **Internal events.** `change`, `set`, `blur` and the dependency events first consult the lock or a user function, then raise an `internal.*` event that drives the state change. This calls each user function once.
- **`src/core/env.d.ts`.** Core compiles without the DOM lib, so the few shared globals are declared by hand.

## Dependencies

A field declares what it depends on, and the form wires the links, because only the form sees the whole graph.

- **Declared on the dependent:** a field lists paths in `dependsOn`. A field with no reaction function can still depend on others, for cross-field validation such as a confirm-password field.
- **Paths:** a plain string is absolute. Inside the function form, `path('qty')` starts beside the field and `row('qty')` at the nearest array row. Keys cannot contain a dot.
- **Types:** `path<number>('qty')` declares the dependency's type. It is an assertion, not a check against the target, because a field is typed before the object around it exists.
- **Targets:** a field, an object or an array. An object or array value is composed when read, which costs O(n) in forms that use it.
- **What triggers it:** a dependency's current value changes, compared with `Object.is`. For an object or array, any commit below it or any row operation counts. Dependents never see unvalidated values.
- **Reaction:** a user function that takes the dependency values and the field's current value, and returns the new value or `KEEP`. The result enters as a code-set value and validates immediately.
- **No reaction** when the field is created, or on `reset` and `hydrate`: defaults and saved data are not overwritten.
- **Revalidation:** a dependency change revalidates the field by default, but only if it has been validated before. This keeps pristine fields from showing errors early. An edit that has not been checked yet is left to blur or the debounce.
- **Batching:** changes made in one tick are delivered in a microtask, so dependents update just after `send` returns.
- **Loops:** `createForm` rejects unknown paths and the loops that are certain from the definition. A path with a row index is left out of that check, since row 2 may depend on row 1, so those loops are rejected when the fields are created. After one, the form links no further dependent fields.
- **Missing row:** a path to a row that does not exist yet is valid, and links when the row appears.
- **Removed row:** the dependent drops the link, receives `dependency.removed` and revalidates under the same rule. The link does not move to the row that shifts into that index.
- **Replaced by `reset` or `hydrate`:** the link reconnects to the new row at the same index, or waits for one. This includes a link dropped earlier by removing a row from the array being restored. No reaction runs.
- **Registration:** a dependent creates its dependencies' actors when it is wired, so it never reads a field that exists in the definition but has no actor.
- **Reading values:** values are read from the dependency actors when needed and never copied into the dependent, so there is no stale copy.

If a reaction fires while the user has a pending edit in the dependent, the reaction wins and cancels the edit.

## Object, array and definition

Objects and arrays are aggregates: they own children, summarise them with counters, and compute their value only when it is read.

**Nodes, creation and ownership**

- Every field, object and array is reached through a node: a small handle around one XState actor, with `send`, `getValue`, `getSnapshot`, `getFlags` and `subscribe`. `createForm` returns the root object's node, which also has `destroy`.
- Actors are created on first access, except a field with a reaction. A node that does not exist yet contributes its definition default, or the value hydrated into its parent, to composed values. Reading such a value runs the field's updater on hydrated data, and an updater that throws shows no error until the field is created.
- A field with `react` and `dependsOn` is created with the form, or with its row, together with the objects and arrays above it. Created later, it would have missed changes and submit would send a stale value. So its mount validation runs then too, and a loop between reactions is reported by `createForm` or the row operation. Creation still runs no reaction.
- `validate` creates every declared field in the existing rows, so nothing goes unchecked for being unseen.
- A parent creates its children with `createActor` and holds them outside its context, not with XState `spawn`: config must be registered before a child starts, and snapshots must not contain children. Context holds counters, errors and row uids.

**Flags and propagation**

| Flag | A field has it when |
| --- | --- |
| `invalid` | Any error is set, including external, updater, comparer and reaction errors |
| `checking` | A validation is running |
| `dirty` | The in-flight value differs from the default |
| `touched` | It has been blurred |
| `pending` | An edit has not been checked yet, including during the debounce |

- A child's flag change adjusts the parent's counters by one, and propagation stops at the first parent whose flag does not flip.
- A new child's flags reach its parent one microtask later, so creating a child during a render does not update its parent.
- A committed value sends a separate notice all the way to the root, costing O(depth), so that validators and dependencies above hear of it even when no flag flips.
- A `reset` or `hydrate` commits nothing. One made directly on a node still tells the ancestors' subscribers, so a composed value on screen is not stale. No validator or reaction runs.

**Destroyed nodes**

A node is destroyed when its row is removed or replaced, or when the form is destroyed.

- `isDestroyed` is true, and its listeners are called once more so they can see it.
- Events and row operations are ignored.
- A child first asked for under a destroyed node is born destroyed and is never wired, so a late render cannot create a live orphan.

**Object**

- Has no in-flight, current or default value of its own. `set`, `hydrate` and `reset` fan out to children by key, and each child applies its own updater and comparer.
- Unknown keys in `set` or `hydrate` are ignored, and keys that are left out stay as they are.

**External errors on objects and arrays**

- Objects and arrays take `setError` and `clearError` too, because a server error path may point at one. The error counts towards `invalid`.
- `validate` keeps it. A commit below, a row operation, `reset`, `hydrate` or a new submit clears it.

**Validators on objects and arrays**

- An optional validator checks the composed value, with an optional async one after it. An array can use it for rules such as "at least one row".
- It runs after a commit below or a row operation, and on `validate`. `reset` and `hydrate` clear its error without running it.
- It waits until no child is checking, collapses several commits in one tick into one run, and aborts an older async run when a newer commit arrives. Its error is stored separately from the children's.

**Array**

- Every row gets a uid from a counter in the array (`r1`, `r2`, and so on). The uid is the actor's identity and the React key, and it is not part of submitted values.
- The array holds an ordered list of uids and a map from uid to row actor. Reordering changes only the list, so no row loses state.
- Operations: `append`, `prepend`, `insert`, `remove`, `move`, `swap` and `replace`. A value given to an inserted or replacing row is that row's default.
- `set` works by index: existing rows keep their uids and rows are added or removed at the tail.
- `hydrate`, `replace` and `reset` make new rows with new uids. `hydrate` also sets a new baseline, `reset` restores the baseline and `replace` keeps it.
- An array is dirty when rows were added, removed or reordered, or a row is dirty.
- While the form is locked, `set`, `reset`, `hydrate` and the row operations are ignored.
- All rows share one template. If rows differ, model them as an object and let the UI choose what to show.
- `set` on a row goes to that row's actor and never remounts it.

**Definition**

The definition is required and explicit. Builders pick the machine kind, so nothing is guessed from values. This sketch uses illustrative names:

```ts
const form = createForm(
  object({
    name: field({ default: '', validate: required }),
    address: object({
      city: field({ default: '' }),
      tags: array({ item: field({ default: '' }) }),
    }),
    items: array({
      item: object({
        qty: field({ default: 1, updater: toNumber }),
        price: field({ default: 0, updater: toNumber }),
        total: field({
          default: 0,
          dependsOn: ({ path }) => [path<number>('qty'), path<number>('price')],
          react: ([qty, price]) => qty * price,
        }),
      }),
    }),
  }),
)
```

Inside a row template, `path('qty')` means the `qty` beside the field in the same row. Value and path types come from the builders. Because rows share one template, the type's size depends on the template and not on the number of rows.

## Form root

The form root is an object plus a submit lifecycle, and the app decides what happens after a submit succeeds.

| Step | What happens |
| --- | --- |
| 1. Flush and validate | External errors from earlier are cleared. Every declared field in the existing rows, and every object and array validator, is sent `validate`, which commits an edit still in its debounce. Fields are not marked touched. |
| 2. Settle | The root waits until nothing is queued and nothing is checking, including chained dependency updates. |
| 3. Gate | If anything is invalid, status returns to `idle` and the result is `'invalid'`. The form exposes the first invalid path. |
| 4. Submit | The handler receives the composed current values, which are all validated, plus an abort signal. |
| 5. Outcome | Success sets status `success`. A thrown error sets status `error` with a form-level error. |

`submit(handler)` resolves `'success'`, `'invalid'`, `'error'` or `'cancelled'`, and never rejects.

Statuses are `idle`, `validating`, `submitting`, `success` and `error`. `form.submission` gives the status, attempt count, first invalid path and form-level error as one serialisable snapshot with its own `subscribe`.

**Rules**

- The form owns the lock, which is on during `validating` and `submitting`. Reactions are internal and are let through.
- `cancel()` aborts the handler and all running checks, including ones the user started, unlocks and returns to `idle`. It does nothing when no submit is running. The form's `reset`, `hydrate` and `destroy` also cancel.
- A `submit` while validating or submitting is ignored and returns the same promise.
- A handler reports server errors by throwing `SubmitError({ fields, form })`. Field errors are mapped by absolute path as external errors. A path that leads nowhere, including `''`, adds its message to the form-level error, joined with `; `.
- The first invalid path follows definition and row order. An invalid child wins over its parent's own error, and `''` means the form itself. It is set at the gate and after server errors, and is not kept live, so resolve it with `getField` at once. `getField` does not accept `''`, and an object or array path needs something focusable to stand for it.
- A dependency loop found while submit creates fields sets status `error` with the loop message. The handler is not called.
- After success the library does nothing. The app can keep the values, call `hydrate(saved)` to make saved data the new default, or call `reset`.
- After `success` or `error`, a user change, a code `set` or a row operation returns the status to `idle` and drops the form-level error. Reactions and blur do not.
- The root keeps a submit attempt count so the UI can show errors only after the first attempt. The form's `reset` and `hydrate` set it to 0 and clear `touched`.
- Fields are not marked touched by submit, so show an error when the field is touched or the count is above 0. With `mount` or `change` validation a field can be invalid before either, and the app decides whether to show it then.
- `getSummary()` gives `isValid`, `isDirty` and `isChecking` from the same counters.

**Queued work**

Child flags, dependency batches and aggregate validator runs each start in a microtask. Between two of them every flag can look settled while more is on the way, so the form counts the microtasks it has queued and submit gates only when the count is zero. This needs no timers.

**Known limits**

- A cancelled object or array check leaves no unchecked mark, so the node can look valid until the next commit or submit.
- A dependency update already queued when `cancel` is called still runs.

## Zod adapter

`actiform/zod` turns a schema into a validator function, so core knows nothing about Zod.

- `zodValidator(schema)` is for `validate`, and `zodAsyncValidator(schema)` for `validateAsync`. Both work on fields, objects and arrays.
- The error is the first issue's message.
- Only the verdict is used. Transforms and coercion do not change the value, so parsing belongs in the updater.
- Zod takes no abort signal. A check for a replaced value finishes and its result is dropped.

## React bindings

The form lives outside React, so components only look up actors and subscribe to them. Mounting or unmounting a component never creates or destroys state.

- **Getting nodes:** a component receives its node from the layer above, for example `form.child('address')` and then `address.child('city')`. Arrays expose their rows through `rows()` as a list of `{ uid, node }`, rendered with `key={uid}`. A utility `getField(form, 'items.2.qty')` looks up a node by absolute path when hierarchy is inconvenient.
- **No context required:** hooks take a node as an argument, such as `useField(node)`. Developers can add their own context.
- **Hooks:** `useField`, `useNode` and `useRows` for fields and rows; `useNodeState` and `useValue` for an object or array; `useSubmission` and `useSummary` for the form; and `useForm`. `useValue` composes the whole subtree after each change below, so it is opt-in.
- **Subscribing:** hooks use `useSyncExternalStore`. A selector chooses what the component needs, and the selection is cached per snapshot, so a selector that returns a new object cannot loop. Selections are compared shallowly (`Object.is`, plus one level of plain objects and arrays), and a hook takes an optional `isEqual`. A component re-renders only when its selection changes.
- **Fields in the definition:** `child()` is get-or-create. It creates the actor on first access and returns the same one afterwards. Being idempotent, it is safe to call during render, and unmount never tears it down.
- **Fields that may not exist:** array rows not yet created, a row removed while its component is still on screen, or a path with no field. `getField` returns `undefined` (a declared field that has no actor yet is created), and a hook given no node or a destroyed one says it is missing. A missing node has nothing to subscribe to, so `useNode(from, path)` watches the arrays along the path and re-renders when the node it leads to appears, goes away or is replaced. `child(key)` on an object is typed as always present; `getField` and array `child(index)` include `undefined`.
- **Lock:** a component learns of it from `useSubmission`, selecting on the status. Prefer one `<fieldset disabled>`, which re-renders no field. A focused input inside it loses focus, so keep submit and cancel outside, and move focus only after the unlocked form has rendered.
- **StrictMode:** the `mount` validation event fires when the actor starts, not when a component mounts, so a double mount does not validate twice.
- **Form lifetime:** an optional `useForm(definition)` creates the form once, so later definitions are ignored. Destruction waits a microtask, so a StrictMode remount keeps the form. React also runs effect cleanups when `<Activity>` hides a tree, which destroys the form: one that must survive that belongs to the app. In development StrictMode also runs the state initializer twice, so a second form is created and never destroyed. Its fields are never created. `useForm` is a convenience, and the default is a form owned by the app.

## Storybook

`apps/storybook` holds the examples. It imports only the public entries, and its form components are example code, not part of the package.

- **Story tests:** every story runs in Chromium through `@storybook/addon-vitest`, and an axe violation fails it. A real browser is needed because jsdom does not reproduce the focus loss of a disabled fieldset. This replaces the planned `vitest-axe`.
- **StrictMode:** the framework's `strictMode` option does not reach story tests, and a nested `<StrictMode>` did not run effects twice. `.storybook/vitest.setup.ts` sets the global the renderer reads. It is a Storybook internal, so check it on each upgrade.
- **Play on request:** the deployed build sets `STORYBOOK_AUTOPLAY=off`, so a play function runs only after **Reload story** or **Rerun**. Storybook has no setting for this, so `src/shared/on-request.ts` listens for the remount event. Check it on each upgrade.
- **Focus:** elements are registered by node, not by path, because a path moves to another row on reorder.
- **Numbers:** the large form shows render counts measured live, and no timings.
- **Not covered:** screen reader testing, and axe in dark mode.

## Releases

- **Versions:** Changesets, one package and one changelog, starting at 0.1.0. While the version is 0.x the API may change.
- **Version step:** on a push to `main` with pending changesets, the release workflow opens a "Version Packages" pull request. This needs write access to contents and pull requests.
- **Publishing:** merging that pull request publishes with provenance, then tags and creates a GitHub release. The merge is the approval; there is no separate gate or dry run.
- **Credentials:** no npm token is stored anywhere. npm cannot set up a trusted publisher for a package that does not exist, so the first version is published by hand with the maintainer's own login and has no provenance. Later versions use trusted publishing from the workflow. A new trusted publisher expires unless it publishes within two days, so add it just before merging a version pull request.
- **Node:** `.nvmrc` names the version used for development, releases and the Storybook deploy. CI also runs the oldest supported version.
- **Storybook:** deployed to GitHub Pages by a manual workflow.

## Spike evidence

A throwaway spike found that one actor per field keeps the cost of a keystroke flat as the form grows, while a single actor for the whole form does not. It compared four designs with a small test field machine (two parallel regions, a sync validator).

| Design | Create (ms) | Memory (MB) | One keystroke (µs) | Validate all (ms) |
| --- | --- | --- | --- | --- |
| A: actor per field | 194 | 39.9 | 5.4 | 62.1 |
| B: one actor, whole form | 3.2 | 5.6 | 3,513 | 2.7 |
| C: plain store, no machine | 0.6 | 3.7 | 0.2 | 1.3 |
| D: machine logic, no actors | 379 | 7.6 | 28.3 | 261 |

The table is for 10,000 fields, no DOM, median of three rounds. For design B, one keystroke cost 18 µs at 100 fields, 518 µs at 1,000 and 3.5 ms at 10,000.

In React with jsdom at 5,000 fields, every design re-rendered exactly one field per keystroke. The isolation comes from subscribing per field, not from state machines.

| Design | Mount, two runs (ms) | Keystroke including commit, two runs (ms) |
| --- | --- | --- |
| A | 293 / 145 | 3.3 / 4.6 |
| B | 111 / 216 | 5.0 / 5.4 |
| C | 105 / 106 | 3.0 / 3.2 |
| D | not run / 102 | not run / 4.6 |

**Decision:** actor per field, created lazily. Design D saves memory but is slower, and it would force us to rebuild async cancellation by hand.

**Conditions:** Intel Xeon at 2.1 GHz, 2 vCPUs, 8 GB RAM, shared cloud machine. Node 22.23.5, XState 5.33.4, React 19.3.1, jsdom. Differences under about 30% between runs are noise. The final benchmark will be rerun on a stated machine with the real field machine, and the README will carry only those numbers.

## Open questions and risks

The riskiest unmeasured assumption is the real field machine's cost.

| Item | Status | Next step |
| --- | --- | --- |
| Real field machine cost | Measured: about 4.3 kB per field with async validation and debounce | See the milestone 4 results |
| Typed path size | Measured, see below. `getField` checks a path but does not autocomplete it | Check editor responsiveness |
| Array operations | Measured at 200 and 1,000 rows. A distant swap at 1,000 rows took about 24 ms, 0.72 ms without React in a one-off script | Profile if it matters |
| Dependencies at scale | Measured: a chain of 100 dependents took about 2 ms | See the milestone 4 results |
| Submit renders | Each field with an async validator renders twice per submit | Revisit if submit on large forms is too slow |
| `remove` in a large array | Has an O(n²) step, whose share of the time is unmeasured | Measure before changing |
| Many `useNode` calls | Each re-walks its path on every change in the arrays it watches; unbenchmarked | Benchmark if used widely |
| Storybook | Pinned at 10.6.9, although 11 has been released | Decide on an upgrade separately |
| `tsdown` | Pre-1.0 at 0.23.7 | Pin the exact version |
| TypeScript | 7.0 has no compiler API until 7.1, and typescript-eslint requires below 6.1 | Pin 6.0.3 |

The MCP server's design is in `packages/actiform-mcp/DESIGN.md` and its ADRs.

**React bindings and field cost** are recorded in `packages/actiform/bench/results/milestone-4.md`, and rerun for the first release in `0.1.0.md`, with the machine and conditions.

**Type cost of about 1,000 declared fields** (`pnpm --filter actiform bench:types`; Apple M4 Pro, Node 24.22.2, TypeScript 6.0.3, median of 5; `tsc` only):

| Case | Check (s) | Total (s) | Instantiations |
| --- | --- | --- | --- |
| Import only | 0.00 | 0.11 | 0 |
| 20 objects of 50 fields | 0.07 | 0.19 | 5,791 |
| Same, plus 1,000 `getField` calls | 0.19 | 0.31 | 85,045 |
| Flat, 1,000 keys | 0.07 | 0.18 | 5,651 |
| 20 arrays of 50-field rows | 0.08 | 0.20 | 7,960 |
| 1,000 fields, 200 reactions | 0.11 | 0.23 | 8,289 |
| Exported form, declarations | 0.07 | 0.21 | 5,789 |

## Milestones 1–6 (done)

The first build ran in six milestones. Each ended with green tests and a stop for review. All six are done; `actiform` was first released as 0.1.0.

| # | Milestone | Done when |
| --- | --- | --- |
| 1 | Repo setup and the base field machine | MIT licence, pnpm workspace, tsdown, CI, lint, publint and attw run. The field machine passes DOM-free tests for the three values, triggers, cancellation and user functions. |
| 2 | Object, array, definition and dependencies | Nested forms, row uids, absolute paths, loop detection and latest-wins validation pass tests. A large definition's type cost is measured. |
| 3 | Form root and Zod adapter | Submit lifecycle, locking, cancel and server error mapping pass tests. |
| 4 | React bindings and benchmark | Render-count tests pass. A nested benchmark with array rows runs at 1,000 and 5,000 fields, and results are recorded with the machine. |
| 5 | Storybook | Stories for login, nested and array forms, async validation and a large form, with accessibility checks. Docs styled with Impeccable. |
| 6 | README and release | README, Changesets, first npm release with provenance, and a deployed Storybook. |

**Planned pins, to verify at setup:** XState 5.33.4, TypeScript 6.0.3, tsdown 0.23.7 (exact), Vitest 5.1.2, Storybook 10.6.9, React 19, Changesets 3.1.0, ESLint 10 with typescript-eslint 8.74. Node 22.18 or later, as tsdown requires.

## Roadmap

The next milestones sharpen what exists. No new feature scope before milestone 11. Each ends with green tests and a stop for review.

| # | Milestone | Done when |
| --- | --- | --- |
| 7 | Release housekeeping | `actiform-mcp@0.1.0` on npm with provenance. Changesets bumps peer dependents only when out of range. The Storybook 11 upgrade decided either way. |
| 8 | Measurement gaps | Benchmarks for `remove` in a large array, many `useNode` calls, and the keystroke time at 25,000 fields, with the cause found or recorded as unknown. Fixes only where the numbers justify them. |
| 9 | Accessibility | Example forms tested with VoiceOver and one other screen reader. Axe checks also run in dark mode. README caveats updated to match. |
| 10 | actiform-mcp with a real model | An eval run with a real model, with the model and client stated. A decision on the 2026-07-28 MCP spec, recorded as ADR 2. Desktop client elicitation re-checked. |
| 11 | API review and 0.2.0 | Every public export listed and kept, renamed or removed. Breaking changes batched into 0.2.0 with a migration note. `getField` path autocomplete designed or dropped. |
| 12 | 1.0 criteria | What 1.0 promises (API stability, supported React, XState and Zod ranges) and what blocks it, written down. |
