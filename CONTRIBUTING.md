# Contributing

actiform is a personal portfolio project. Issues are welcome. Please open one before a pull
request, so that no work is wasted.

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

1. Run `pnpm changeset version` and merge the result through a pull request.
2. Run the Release workflow on `main` as a dry run and check the listed files.
3. Run it again with dry run off, then approve the `npm` environment.

The workflow uses npm trusted publishing, so there is no token. A new trusted publisher expires
unless it publishes within two days.

### First release only

npm cannot trust a workflow for a package that does not exist, so version 0.1.0 is published by
hand, from a clean and up to date `main`. It has no provenance statement.

```bash
nvm use
pnpm install --frozen-lockfile
pnpm build
pnpm check:pkg
pnpm lint
pnpm typecheck
pnpm test
cd packages/actiform
pnpm pack          # check the listed files
npm login
npm publish ./actiform-0.1.0.tgz --access public
```

Then add the trusted publisher in the package settings on npmjs.com, just before the next release:
repository `ahntn/actiform`, workflow `release.yml`, environment `npm`, with "Allow npm publish"
ticked.
