# Contributing

Issues are welcome. Please open one before a pull request, so that no work is wasted. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Setup

Node 22.18 or later and pnpm. `.nvmrc` names the version used for development and releases
(`nvm use`).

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

## Releases

For maintainers. A published version can never be reused.

1. Merge changes with their changesets into `main`.
2. The Release workflow opens a "Version Packages" pull request. Check the version and changelog.
   CI does not start by itself on this pull request; close and reopen it to run the checks.
3. Merge it. The workflow publishes to npm, tags the commit and creates a GitHub release.

Setup, once:

- GitHub, Settings, Actions, General: allow Actions to create and approve pull requests.
- npmjs.com, package settings: add a trusted publisher with repository `ahntn/actiform`, workflow
  `release.yml`, no environment, and "Allow npm publish" ticked. It expires unless it publishes
  within two days, so add it just before merging a version pull request.

Version 0.1.0 was published by hand and has no provenance statement.
