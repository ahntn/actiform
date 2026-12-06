import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { startAgent } from './harness.ts';

// Records one scripted session against the demo form and writes it to docs/demo-transcript.md.
// Every line is what the server really returned. The "agent" is a script, not a model: it makes
// one mistake on purpose (a guest count the form refuses) so the transcript shows the error path.

const agent = await startAgent({ person: 'approves' });
const lines: string[] = [];

const step = async (note: string, tool: string, args: Record<string, unknown> = {}) => {
  const result = await agent.call(tool, args);
  lines.push(`**Agent** — ${note}`, '', '```', `${tool} ${JSON.stringify(args)}`, '```', '');
  lines.push('**Server** replied:', '', '```json', JSON.stringify(result.data, null, 2), '```', '');
  return result;
};

await step('What am I filling in?', 'describe_form');
await step('Name.', 'set_field', { path: 'name', value: 'Ada Lovelace' });
await step('Email.', 'set_field', { path: 'email', value: 'ada@example.com' });
await step('Twelve guests (the form allows 8).', 'set_field', { path: 'guests', value: 12 });
await step('Read the error, so choose 2 instead.', 'set_field', { path: 'guests', value: 2 });
await step('Check-in.', 'set_field', { path: 'checkIn', value: '2027-03-01' });
await step('Check-out.', 'set_field', { path: 'checkOut', value: '2027-03-04' });
await step('Country. The server reports the currency changed.', 'set_field', {
  path: 'country',
  value: 'DE',
});
await step('Access code (a secret, so shown redacted).', 'set_field', {
  path: 'accessCode',
  value: 'ZX-4821-secret',
});
const requested = await step('Ask to submit. Nothing is sent yet.', 'request_submit');
const id = String(requested.data['pendingId']);

const confirmed = await agent.call('confirm_submit', { pendingId: id });
lines.push(
  '**Person** — while `confirm_submit` runs, the client shows a dialog with this text and an unticked "approve" box. They tick it and accept:',
  '',
  '```',
  agent.asked[0] ?? '(no dialog was shown)',
  '```',
  '',
);
lines.push(
  '**Agent** — Confirm, using the id from the summary.',
  '',
  '```',
  `confirm_submit ${JSON.stringify({ pendingId: id })}`,
  '```',
  '',
  '**Server** replied:',
  '',
  '```json',
  JSON.stringify(confirmed.data, null, 2),
  '```',
  '',
);
await agent.close();

const header = `# Demo transcript

One real run of \`actiform-mcp --demo\`, recorded by \`evals/transcript.ts\`. The agent is a script
that makes one mistake on purpose, not a language model, and the person is a script that ticks the
box. What the server sends back is unedited. Regenerate with \`pnpm --filter actiform-mcp transcript\`.

`;
writeFileSync(
  fileURLToPath(new URL('../docs/demo-transcript.md', import.meta.url)),
  header + lines.join('\n'),
);
