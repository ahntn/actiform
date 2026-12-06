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

  it('offers exactly these tools, each with a real description', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'confirm_submit',
      'describe_form',
      'get_state',
      'request_submit',
      'set_field',
      'validate',
    ]);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBeDefined();
      expect(tool.annotations?.destructiveHint).toBe(tool.name === 'confirm_submit');
      expect(tool.description?.length).toBeGreaterThan(80);
      expect(tool.outputSchema).toBeDefined();
    }
    // Only the tool that can send data out of the form says so.
    expect(
      tools.filter((tool) => tool.annotations?.openWorldHint).map((tool) => tool.name),
    ).toEqual(['confirm_submit']);
    const readOnly = tools.filter((tool) => tool.annotations?.readOnlyHint === true);
    expect(readOnly.map((tool) => tool.name).sort()).toEqual(['describe_form', 'get_state']);
  });

  it('returns structured content that matches the declared output schema', async () => {
    const client = await connect();
    const described = await client.callTool({ name: 'describe_form', arguments: {} });
    expect(described.isError).toBeFalsy();
    expect(described.structuredContent).toMatchObject({ title: 'Sign up' });

    const state = await client.callTool({ name: 'get_state', arguments: {} });
    expect(state.structuredContent).toMatchObject({ dirty: false });
  });

  it('sets a field and validates over MCP', async () => {
    const client = await connect();
    const set = await client.callTool({
      name: 'set_field',
      arguments: { path: 'email', value: 'nope' },
    });
    expect(set.isError).toBeFalsy();
    expect(set.structuredContent).toMatchObject({ accepted: false, value: '' });

    const checked = await client.callTool({ name: 'validate', arguments: {} });
    expect(checked.structuredContent).toMatchObject({ valid: false });
  });

  it('answers a malformed call with an error the agent can read', async () => {
    const client = await connect();
    const wrongType = await client.callTool({
      name: 'set_field',
      arguments: { path: 'name', value: 42 },
    });
    expect(wrongType.isError).toBe(true);
    expect(JSON.stringify(wrongType.content)).toMatch(/takes a string/);

    const noValue = await client
      .callTool({ name: 'set_field', arguments: { path: 'name' } })
      .catch((error: unknown) => error);
    const failed = noValue instanceof Error || (noValue as { isError?: boolean }).isError === true;
    expect(failed).toBe(true);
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
