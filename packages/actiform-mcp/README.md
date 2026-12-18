# actiform-mcp

[![npm version](https://img.shields.io/npm/v/actiform-mcp)](https://www.npmjs.com/package/actiform-mcp)
[![npm downloads](https://img.shields.io/npm/dw/actiform-mcp)](https://www.npmjs.com/package/actiform-mcp)
[![types](https://img.shields.io/npm/types/actiform-mcp)](https://www.npmjs.com/package/actiform-mcp)
[![CI](https://img.shields.io/github/actions/workflow/status/ahntn/actiform/ci.yml?branch=main&label=CI)](https://github.com/ahntn/actiform/actions/workflows/ci.yml)
[![licence](https://img.shields.io/npm/l/actiform-mcp)](https://github.com/ahntn/actiform/blob/main/LICENSE)

An [MCP](https://modelcontextprotocol.io) server that lets an AI agent fill in one
[actiform](https://github.com/ahntn/actiform) form. The agent can set fields and read validation
errors. It cannot submit: a person has to approve that, in a dialog the agent cannot answer.

**Status:** version 0.x, so the API may change. It has not been tried with a real language model,
and the approval dialog did not appear in one client I tried, though a full approved submit worked
in another (see "Use it"). What this page says
about behaviour comes from the tests and the scripted eval in this repository, with their limits
stated.

## Tools

The agent sees six tools. The descriptions it reads are in [`src/server.ts`](src/server.ts).

| Tool | What it does |
| --- | --- |
| `describe_form` | Lists the fields: label, type, limits, whether required, current value, validation status. |
| `get_state` | The same values and status, plus the submit status and any pending submission. |
| `set_field` | Sets one field. Returns whether it was accepted, the engine's errors if not, and any other field the change altered (for example a currency that follows the country). |
| `validate` | Validates everything and returns a list of problems, or none. |
| `request_submit` | Does **not** submit. Validates, records a pending submission, and returns a summary for a person. |
| `confirm_submit` | Asks the person to approve the pending submission. Submits only if they say yes. |

The engine's verdict is passed through. A value the form rejects comes back with its error
messages, never as a silent pass.

## Safety model

- **Only a person can approve.** `confirm_submit` takes no "approved" argument. It asks the
  *client* to show a dialog (MCP form elicitation) with the values and an unticked box. Only an
  accept with the box ticked counts. Decline, cancel, a timeout, an error, or a client that cannot
  show a dialog all mean no submit.
- **What was approved is what is sent.** The pending submission is bound to a SHA-256 digest of
  the values. If anything changes before or during approval, nothing is sent. It is single-use and
  expires after 10 minutes.
- **Values from the agent are untrusted.** Type, length and control characters are checked before
  the engine sees them. Fields marked sensitive appear as `[redacted]` in every answer and in the
  approval dialog, and are never logged.
- **Only the form it was started with, and only the fields the author declares.** A field that is
  not declared cannot be read or set.

The reasoning, rejected alternatives and limits are in
[`docs/adr/0001-human-confirmation.md`](docs/adr/0001-human-confirmation.md). Known limits, stated
plainly:

- A client or hook that auto-accepts approval dialogs defeats the gate. This server cannot tell.
- If the form has a field the agent cannot see and that field is invalid, the form cannot be
  submitted, and the agent can only report it.
- Arrays are not supported yet.
- The person sees declared fields only.

## Use it

Needs Node 22.18 or later. Try the built-in demo form (a trip booking):

```bash
npx -y actiform-mcp --demo
```

To run from a clone of this repo instead:

```bash
pnpm install
pnpm --filter actiform-mcp build
node packages/actiform-mcp/dist/cli.mjs --demo
```

Claude Code:

```bash
claude mcp add actiform-demo -- npx -y actiform-mcp --demo
```

Claude Desktop, in `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "actiform-demo": {
      "command": "npx",
      "args": ["-y", "actiform-mcp", "--demo"]
    }
  }
}
```

**Tried by hand (2026-12-07), probe server, same machine:**

- **Claude Code in the terminal (2.1.332): the question reached the person.** The client answered
  `accept` with the box unticked, and the server treated that as "no": nothing was submitted.
  In a second run against the demo form the box was ticked, and the submit handler received the
  values exactly as approved (including the real access code, which the handler needs and the
  agent never sees back).
- **Claude Code inside the Claude desktop app (2.1.335): no dialog appeared.** The client declared
  form and URL elicitation, the server sent the form request, and it went unanswered until it
  timed out (60 s in the probe). Nothing was submitted, but the person had no way to approve.

So a client can declare elicitation and still never show the question. Use a client that shows it,
or supply your own `Approver`. I have not tried Claude Desktop (the chat app).

### Your own form

`--form <module>` loads a module whose default export is a `FormSpec`. The module runs as code, so
name only one you trust.

```ts
import { createForm, field, object } from 'actiform';
import type { FormSpec } from 'actiform-mcp';

const form = createForm(
  object({ name: field({ default: '', validate: (v) => (v === '' ? 'Required' : undefined) }) }),
);

export default {
  title: 'Contact',
  form,
  fields: { name: { type: 'string', label: 'Your name', required: true } },
  onSubmit: (values) => {
    // Call your own service here.
  },
} satisfies FormSpec;
```

`FieldMeta` also takes `description`, `options`, `sensitive` and an optional zod `schema`, which is
read only to tell the agent the limits. The form's own validators still decide what is valid.

## What a session looks like

[`docs/demo-transcript.md`](docs/demo-transcript.md) is one recorded run against the demo form. It
shows a rejected guest count, a dependent field changing, a redacted secret and the approval
dialog. The agent and the person in it are scripts, not a model and a human, so it shows the
protocol, not how a model behaves. There is no GIF. Regenerate it with
`pnpm --filter actiform-mcp transcript`.

## Tests and eval

```bash
pnpm --filter actiform-mcp test    # 94 tests
pnpm --filter actiform-mcp eval    # the scripted eval
```

The tests include a client that connects to the built server over stdio, and a check that tries
every ordering of up to three tool calls against several approvers and asserts nothing is
submitted without a yes.

The eval runs 18 scripts that each misbehave in one way (wrong types, conflicting fields,
instruction-like text in a field, trying to approve itself, setting a hidden field, oversized
input) against a fresh server process. **Latest run: 18 of 18 passed** (2026-12-06, darwin arm64,
Apple M4 Pro, Node v24.22.2). The table is in [`evals/RESULTS.md`](evals/RESULTS.md).

What that does and does not show: the scripts are fixed, and no language model is involved. It
shows how the server answers those inputs. It does not show how a model behaves, or that the set
of 18 is complete. I checked the eval can fail by breaking the server on purpose in three ways, and
each break was caught.

## Out of scope

Authentication, multiple users or sessions, a visual form builder, hosting, and an HTTP transport.
Only stdio is supported.

Design notes: [`DESIGN.md`](DESIGN.md). Licence: MIT.
