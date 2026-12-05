# Contributing

actiform is a personal portfolio project. Issues are welcome. Please open one before a pull
request, so that no work is wasted.

## Setup

Node 22.18 or later and pnpm.

```bash
pnpm install
pnpm build   # first: the stories and README examples import the built package
pnpm --filter @actiform/storybook exec playwright install chromium   # for story tests
pnpm test
pnpm lint
pnpm typecheck
pnpm check:pkg
```

## Rules

- Read `docs/DESIGN.md` before changing behaviour.
- `src/core` never imports React or DOM types.
- Small commits, one concern each, with an imperative subject.
- A change that users can see needs a changeset: `pnpm changeset`.
