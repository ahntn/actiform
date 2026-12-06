# ADR 1: How a person confirms a submit

Status: accepted, 2026-12-06.

## Context

An agent fills the form, but a person must decide whether it is sent. The agent can call any
tool, so no tool may carry the decision. The decision has to enter through a path the agent's
output cannot reach.

What was checked before deciding (read in full on the spec pages, 2026-12-06):

- MCP **elicitation** lets a server ask the client's user a question during a request. The
  client shows its own UI. The server only sees `accept` (with content), `decline` or `cancel`.
- Form mode takes a flat schema of strings, numbers, booleans and enums. Servers MUST NOT use it
  to request passwords, API keys, tokens or payment credentials. Clients MUST say which server is
  asking, offer decline and cancel, and let the user review before sending. An empty
  `elicitation: {}` capability means form mode only.
- `@modelcontextprotocol/sdk` 1.32.2 implements spec **2025-11-25**. A newer spec, **2026-07-28**,
  exists. It keeps form mode and the same yes/no shape, but delivers the question inside a retried
  request rather than as a server-to-client request. Upgrading the SDK will need this code
  revisited.
- Claude Code documents form-mode elicitation as supported. One public bug report says a
  form request was auto-declined in an interactive session. I did not find a source for Claude
  Desktop either way, so I treat it as **unknown**.
- Tried by hand on 2026-12-07 with a probe server. Terminal Claude Code 2.1.332 asked the person
  (the answer came back `accept` with the box unticked, so nothing was submitted). A later run
  against the demo form with the box ticked submitted the approved values. Claude Code
  2.1.335 inside the Claude desktop app declared `elicitation: {form, url}` and then never answered
  the form request, which timed out. A declared capability is therefore not proof that a person
  can be asked. Claude Desktop (the chat app) is untried.
- Neither spec says anything about clients answering form requests automatically. A client
  (or a hook the user wrote) can do so.

## Decision

1. **Only a function the server owner supplies can approve.** `confirm_submit` takes a
   `pendingId` and nothing else. It calls an `Approver`; only the exact answer `'approved'` lets
   the submit run. Any other answer, a thrown error, or a wrong type means no.
2. **The default `Approver` is form elicitation**: one boolean box that starts unticked, with a
   message listing the values the agent entered. Accepting without ticking, declining and
   cancelling all mean no.
3. **Fail closed.** If the client has no elicitation support, the question fails, or it times
   out, `confirm_submit` returns `no-approval-channel`. The pending submission stays, nothing is
   sent, and the agent is told not to retry or work around it.
4. **What the person approves is what is sent.** `request_submit` fingerprints (SHA-256) the
   composed form values. The fingerprint is checked before the question, after the answer, and
   again inside the submit handler. Any difference, including a change made behind the tools,
   gives `stale` and sends nothing. `set_field` also voids a pending submission at once.
5. **Single use, and short lived.** The pending submission is removed before the handler runs.
   It expires after 10 minutes, including while the person is deciding. One question is open at
   a time; a second call gets `awaiting-human`.
6. **Nothing secret is shown or logged.** Sensitive values appear as `[redacted]` in the
   question and in tool output. A handler's error text is not passed to the agent. The server
   writes nothing to the console or the process streams.
7. **Embedders can replace the approver** (`createFormServer(spec, { approve })`). This is also
   how tests stand in for the person.

## Why not the alternatives

- **`confirm_submit` carrying a flag or code from the agent.** The agent writes tool arguments,
  so it would be approving itself. Extra arguments are ignored, and a test sends some.
- **A code printed to the server's terminal that the person types back to the agent.** The agent
  would relay it, and a prompt-injected agent could read it from any tool that sees the terminal.
- **Reading the terminal directly (`/dev/tty`).** Fragile, and not available when the client
  starts the server without one.
- **URL-mode elicitation or a local approval page.** It could carry secrets the form mode may not,
  but it needs an HTTP surface and auth, both out of scope for 0.1.
- **Sampling.** That asks a model, not a person.

## Consequences and limits

- The server cannot make a client show real UI. A client that auto-accepts, or a user hook that
  does, defeats the gate. The gate guarantees that *no tool call* can approve; it does not
  guarantee the client is honest.
- Without elicitation support (Desktop is unverified) the form can be filled but not submitted
  from the agent side. Embedders can supply their own approver.
- A person reviews only declared fields. Undeclared fields are the author's defaults and are
  submitted with them. Authors should keep secrets and surprises out of those.
- An undeclared field that is invalid by default makes the form unsubmittable. `request_submit`
  reports it as a problem the agent cannot fix, rather than failing at startup, because finding
  it needs async validation.
- A person who is reviewing a long list of values can still approve something unwise. Injection-
  style text in a field is shown quoted and truncated; it is not interpreted.

## How it is checked

`tests/submit-gate.test.ts` covers each status and race. `tests/no-bypass.test.ts` runs every
ordering of up to three calls (four for a plain "no") against a person who says no, unavailable,
something else, or errors, and requires zero submits. A control run with a "yes" requires at
least one, so the test cannot pass by accident. `tests/elicitation.test.ts` does the same over a
real MCP client, including one that cannot ask. I also broke the gate on purpose three ways
(treating any non-decline as a yes, dropping the re-check after the answer, and not clearing the
pending submission), and each made tests fail.
