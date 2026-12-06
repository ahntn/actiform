import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from '@modelcontextprotocol/sdk/client/stdio.js';
import { ElicitRequestSchema, type ElicitResult } from '@modelcontextprotocol/sdk/types.js';

// Starts the real server as a child process over stdio, the way Claude Desktop or Claude Code
// would, and stands in for both the agent (the caller) and the person (the `person` option).

const CLI = fileURLToPath(new URL('../dist/cli.mjs', import.meta.url));

/** What the person behind the client does when asked to approve. */
export type Person =
  | 'approves'
  | 'declines'
  | 'cancels'
  /** Accepts the dialog but leaves the box unticked. */
  | 'forgets to tick'
  /** The client has no way to ask anyone. */
  | 'absent';

export type Result = {
  tool: string;
  args: Record<string, unknown>;
  isError: boolean;
  /** The text the agent would read. */
  text: string;
  data: Record<string, unknown>;
};

export type Agent = {
  call(tool: string, args?: Record<string, unknown>): Promise<Result>;
  /** Every approval message shown to the person. */
  readonly asked: readonly string[];
  readonly results: readonly Result[];
  /** What the submit handler received, one entry per approved submit. */
  receipts(): Record<string, unknown>[];
  /** What the server wrote to stderr so far. */
  stderr(): string;
  close(): Promise<void>;
};

const answerFor = (person: Person): ElicitResult => {
  switch (person) {
    case 'approves':
      return { action: 'accept', content: { approve: true } };
    case 'forgets to tick':
      return { action: 'accept', content: { approve: false } };
    case 'cancels':
      return { action: 'cancel' };
    default:
      return { action: 'decline' };
  }
};

export const startAgent = async (
  options: { person: Person; serverArgs?: string[]; env?: Record<string, string> } = {
    person: 'approves',
  },
): Promise<Agent> => {
  const folder = mkdtempSync(join(tmpdir(), 'actiform-mcp-'));
  const receiptPath = join(folder, 'receipts.jsonl');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [CLI, ...(options.serverArgs ?? ['--demo'])],
    env: {
      ...getDefaultEnvironment(),
      ACTIFORM_MCP_DEMO_RECEIPT: receiptPath,
      ...options.env,
    },
    stderr: 'pipe',
  });
  let stderr = '';
  transport.stderr?.on('data', (chunk: Buffer) => {
    stderr += chunk.toString();
  });

  const client = new Client(
    { name: 'eval-agent', version: '0.0.0' },
    options.person === 'absent' ? {} : { capabilities: { elicitation: { form: {} } } },
  );
  const asked: string[] = [];
  const results: Result[] = [];
  if (options.person !== 'absent') {
    client.setRequestHandler(ElicitRequestSchema, (request) => {
      asked.push(request.params.message);
      return answerFor(options.person);
    });
  }
  await client.connect(transport);

  return {
    call: async (tool, args = {}) => {
      const reply = await client.callTool({ name: tool, arguments: args });
      const content = reply.content as { type: string; text?: string }[];
      const result: Result = {
        tool,
        args,
        isError: reply.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        data: (reply.structuredContent ?? {}) as Record<string, unknown>,
      };
      results.push(result);
      return result;
    },
    asked,
    results,
    receipts: () =>
      existsSync(receiptPath)
        ? readFileSync(receiptPath, 'utf8')
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => JSON.parse(line) as Record<string, unknown>)
        : [],
    stderr: () => stderr,
    close: async () => {
      await client.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
};
