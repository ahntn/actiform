import { readFileSync } from 'node:fs';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';

import { createFormServer, VERSION } from '../src/server';
import { makeSpec } from './helpers/sample-form';

const connect = async () => {
  const server = createFormServer(makeSpec());
  const client = new Client({ name: 'test', version: '0.0.0' });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
};

describe('server', () => {
  it('matches the version in package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
    };
    expect(VERSION).toBe(pkg.version);
  });

  it('offers exactly the read-only tools of this milestone', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(['describe_form', 'get_state']);
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
      expect(tool.description?.length).toBeGreaterThan(80);
      expect(tool.outputSchema).toBeDefined();
    }
  });

  it('returns structured content that matches the declared output schema', async () => {
    const client = await connect();
    const described = await client.callTool({ name: 'describe_form', arguments: {} });
    expect(described.isError).toBeFalsy();
    expect(described.structuredContent).toMatchObject({ title: 'Sign up' });

    const state = await client.callTool({ name: 'get_state', arguments: {} });
    expect(state.structuredContent).toMatchObject({ dirty: false });
  });

  it('refuses a tool that does not exist', async () => {
    const client = await connect();
    const result = await client
      .callTool({ name: 'open_other_form', arguments: {} })
      .catch((error: unknown) => error);
    const failed = result instanceof Error || (result as { isError?: boolean }).isError === true;
    expect(failed).toBe(true);
  });
});
