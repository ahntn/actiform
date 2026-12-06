# actiform-mcp design notes

An MCP server that lets an AI agent fill one actiform form. A person approves the submit.
This is a portfolio project: nobody uses it yet, and no number here comes from real use.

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
