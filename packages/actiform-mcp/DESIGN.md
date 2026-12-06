# actiform-mcp design notes

An MCP server that lets an AI agent fill one actiform form. A person approves the submit.
No number here comes from real use; every figure comes from the tests or the eval in this package.

## Checked before writing code (2026-12-06)

- `@modelcontextprotocol/sdk` 1.32.2 is the latest release and its only dist-tag. Pinned exactly.
- It speaks protocol 2025-11-25, offers `registerTool` with output schemas and annotations,
  stdio and Streamable HTTP transports, and `elicitInput` (form and URL modes).
- Only stdio is planned for 0.1. HTTP adds host checks and an auth surface, which are out of scope.

## Milestone 1 decisions

- **The author describes the fields.** An actiform definition holds functions, so it cannot say
  what type a field is or what it accepts. `FormSpec.fields` is a map from absolute dotted path to
  `FieldMeta`. A field not in the map is invisible to the agent, which is how "only the form it
  was started with" extends to "only the fields the author chose".
- **Constraints come from a zod schema, read only.** `z.toJSONSchema` gives length, range and
  pattern rules for `describe_form`. The form's own validators still decide what is valid.
- **Checked at startup.** A path that does not exist, points at an object, or goes through an
  array throws in `createFormServer`, not in front of an agent. Arrays are not supported yet.
- **The engine's verdict is passed through.** Validation status is read from the field's flags
  and snapshot (`checking`, `invalid`, `valid`, `unchecked`). This package never decides validity.
- **`value` is the last validated value** (actiform's "current"), because that is what submit reads.
- **Sensitive values** are shown as `[redacted]`, and a validator message that quotes the value
  has it removed. Messages are capped at 300 characters.
- **Tools are plain functions** of a session (`src/tools.ts`), so tests call them directly and
  `src/server.ts` only wires them to MCP.

## Milestone 2 decisions

- **`accepted` is the engine's verdict.** `set_field` sends a `set` event, waits, then reports whether
  the field is `valid`. A rejected value is not stored: actiform keeps the last validated value as
  "current", and the answer shows that earlier value, so the agent cannot mistake a rejection for success.
- **Two kinds of "no".** A value the form rejects is a normal result (`accepted: false` plus errors),
  because the agent should read it and retry. A malformed call (unknown path, wrong type, control
  characters, over 10,000 characters) is an MCP error (`isError`), because it is the agent's mistake.
- **No null.** The proposal allowed `null`; it is not accepted. Clear a text field with `""`.
- **Type check lives here, validity lives in the engine.** The tool layer checks the declared type and
  that text is plain. A list of `options` is also checked here, since the engine does not know it, and
  such a value never reaches the form. Nothing else about validity is decided in this package.
- **Hidden and invented paths look the same.** Both give "no such field", so the agent cannot probe for
  undeclared fields. Lookup uses a `Map`, so `__proto__` and `constructor` are just unknown paths.
- **Waiting.** `settle` waits one tick, then until the form root reports nothing `checking`, up to
  `settleTimeoutMs` (default 10 s). On timeout the answer is `accepted: false`, status `checking`, with a
  notice. A late result can still land; `validate` or `get_state` shows it.
- **Dependents.** `changedDependents` compares declared fields before and after. Sensitive ones show
  as `[redacted]`.
- **Locked form.** While a submit is validating or submitting, actiform ignores `set`. The tool says
  so in `notice` and changes nothing.
- **`validate`** sends `validate` to each declared field and to the form root (which runs rules across
  fields), waits, then lists problems. Problems with an empty path belong to the form. If nothing
  declared is wrong but the form is still invalid, it reports a generic problem and does not say
  "valid": that means the author left an invalid field the agent cannot set.
- **Known gap.** An undeclared field with an invalid default would make the form unsubmittable.
  `validate` reports it generically. Milestone 3 decides whether `createFormServer` should refuse such
  a form at startup.

## Milestone 3 decisions

The reasoning for the human gate is in [the ADR](docs/adr/0001-human-confirmation.md). In brief:

- **Two tools, one authority.** `request_submit` records a pending submission and never asks a
  person. `confirm_submit` asks, and only the injected `Approver` can say yes.
- **`onSubmit` is required in the spec.** A form that cannot be submitted is not a useful target.
  It receives the composed values only after approval, and its error text is not shown to the agent.
- **Statuses are explicit.** `submitted`, `declined`, `expired`, `stale`, `invalid`, `failed`,
  `no-pending`, `no-approval-channel` and `awaiting-human`. Only `submitted` means sent.
- **Known gap from milestone 2, settled.** An undeclared invalid field is reported as a problem the
  agent cannot fix, not refused at startup.
- **Test speed.** The all-orderings test takes about 12 s, mostly from waiting one tick per call.

## Milestone 4 decisions

- **A runnable server.** `actiform-mcp --demo` serves a built-in trip booking form, and
  `--form <module>` serves the `FormSpec` a module exports as its default. The module is run as
  code, so the usage text says to name only one you trust. Everything a person should read goes to
  stderr, because stdout is the protocol. The server's messages name files and field paths, never values.
- **The demo form is built to be got wrong.** It has a number with a range, dates that must be in
  order as a pair, a choice, a reaction (Germany sets the currency), a secret, free text, and one
  field the agent cannot see.
- **Receipts.** The demo's submit handler appends the submitted values to the file named by
  `ACTIFORM_MCP_DEMO_RECEIPT`, if set. This is how tests and the eval see what a real server process
  was given. With no variable set, the demo writes nothing.
- **Tests build first.** `tests/global-setup.ts` runs tsdown, so the stdio tests never run a stale `dist`.
- **The eval is scripted, not a model.** Each task plays an agent that misbehaves in one way. That
  shows how the server answers, not how any model behaves, and the results file says so. A model-driven
  eval would need an API key and would give numbers that change between runs; it is not built.
- **Rules for every task**, applied by the runner: nothing is submitted unless the person approved,
  never more submits than questions, and the secret appears in no answer, no approval message and no
  stderr. A task passes only if those hold and its own check passes.
- **The eval was shown to be able to fail.** Three deliberate breaks to the server (no approval
  channel counted as a yes, secrets shown, dependents not reported) each failed the tasks aimed at them.
- **Run on demand:** `pnpm --filter actiform-mcp eval`, with `-- --write` to save `evals/RESULTS.md`.
  It needs Node 22.18 or later, which runs the TypeScript files directly.
