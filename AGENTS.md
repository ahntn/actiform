# actiform

Headless, XState-based form engine with React bindings. One actor per field, so typing in one field of a large nested form costs the same as in a small one.

Public library, MIT licence, published to npm as `actiform`. Repo: github.com/ahntn/actiform. Design: `docs/DESIGN.md` (read it before changing behaviour).

## Local context

If `AGENTS.local.md` exists in this folder, read it before starting work. It is a private file on the maintainer's machine and is never committed. Contributors can ignore this section.

## Rules that never bend

1. **Clean-room.** Everything is designed from scratch. No code, screenshots, schemas, naming or examples from any employer or client, and never mention them in code, docs, commits or tests.
2. **Honest README.** No claims of production use, users or metrics that don't exist. Any performance number must come from a benchmark in this repo, reported with machine and conditions.
3. **The owner must be able to explain every file.** Readable code, short comments that explain *why*, small commits (one concern each), no clever abstractions without a reason written down in `docs/DESIGN.md`.
4. **Stop after each milestone** with tests green, show what changed, and wait for review. Do not start the next milestone unprompted.
5. **Ask before adding a dependency** that is not in the planned pins below.
6. **Don't change the agreed architecture** (one actor per field, three values, absolute paths, parent-owned actors) without asking. If it looks wrong, say so and propose; don't silently deviate.

## Packages

One published package `actiform` with sub-exports, inside a pnpm workspace.

| Import | Needs |
| --- | --- |
| `actiform` | Plain Node or browser. **Never imports React or DOM types.** |
| `actiform/react` | React 19, optional peer |
| `actiform/zod` | Zod, optional peer |

```
packages/actiform/     src/core, src/react, src/zod, tests, tsdown config
packages/actiform-mcp/ MCP server for an actiform form (stdio), evals
apps/storybook/        stories, docs theme (Impeccable)
docs/DESIGN.md         design spec
```

- `src/core` has its own tsconfig without `dom` lib, plus a lint rule banning `react` imports there.
- One version, one changelog (Changesets). publint and `@arethetypeswrong/cli` check every entry.
- The MCP server is `packages/actiform-mcp` (npm `actiform-mcp`): a separate workspace package, not a sub-export. It has its own README, ADR and design notes. Keep machine state serialisable.

## Pins (verify at setup, then pin exact)

XState 5.33.4 · TypeScript 6.0.3 · tsdown 0.23.7 (exact, pre-1.0) · Vitest 5.1.2 · Storybook 10.6.9 · React 19 · Changesets 3.1.0 · ESLint 10 + typescript-eslint 8.74 · Node >=22.18 · pnpm. Use **tsdown, not tsup**. If a pin does not exist or conflicts, report it; do not silently pick another.

## Core design in brief (details in docs/DESIGN.md)

- Kinds: `field` (leaf), `object`, `array`, chosen explicitly by builders `field()`, `object()`, `array()`.
- One XState actor per node, created lazily via get-or-create `child()`. Never torn down on unmount.
- Field has three values: **default** (baseline for dirty/reset), **in-flight** (what the input shows), **current** (last *validated* value; what dependents, parents and submit read).
- Validation validates the in-flight value, never while it is changing. Pass promotes in-flight to current. Fail keeps current. New keystroke cancels a running check; stale results are dropped.
- User functions live in config, not state (snapshots stay serialisable): updater (preprocess, default identity), comparer (default `Object.is`), validator (gets value, default, dependency values, abort signal), dependency reaction (returns value or `KEEP`).
- Triggers: on change (after debounce), on blur (flushes debounce), on mount (once, at actor start), dependency change (only if validated before), submit/`validate` (always). `set` from code validates immediately; `hydrate`/`reset` skip validation.
- Dependencies: absolute dotted paths in `dependsOn`, wired by the form, loops rejected at registration, same-tick changes batched. No wildcards.
- Object/array hold O(1) counters (invalid, checking, dirty, touched, pending), not copies of child values. Array rows have counter uids (`r1`, `r2`…) used as actor identity and React key.
- Form root = object + submit lifecycle (`idle`, `validating`, `submitting`, `success`, `error`). Locked while validating/submitting. After `success` or `error`, a user change, a code `set` or a row operation returns the status to `idle`.
- React: hooks take an actor, `useSyncExternalStore` with selectors, missing field returns a "missing" binding rather than throwing, StrictMode-safe.

## Out of scope

Multi-step flows, an MCP server inside `actiform` itself, server-defined form loading, field visibility (rendering concern), visual builder, UI component library.

## Commands

```
pnpm install
pnpm test        # vitest, no DOM for core; stories need a build and Chromium
pnpm lint        # eslint + prettier --check
pnpm typecheck
pnpm format
pnpm build       # tsdown
pnpm check:pkg   # publint + attw, run after build
pnpm bench       # field creation baseline
pnpm storybook   # builds the package, then starts the dev server
pnpm build:storybook
```

## Commit style

Small, imperative, one concern. Body explains *why* when non-obvious.
