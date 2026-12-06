import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ElicitRequestSchema, type ElicitResult } from '@modelcontextprotocol/sdk/types.js';

import { createFormServer, type ServerOptions } from '../../src/server';
import type { FormSpec } from '../../src/spec';

export type Person = (params: {
  message: string;
  schema: unknown;
}) => ElicitResult | Promise<ElicitResult>;

/**
 * Connects a client to a server over memory. `person` stands for the human behind the
 * client: it answers the approval dialog. Without one, the client cannot ask anyone.
 */
export const connect = async (spec: FormSpec, person?: Person, options?: ServerOptions) => {
  const server = createFormServer(spec, options);
  const client = new Client(
    { name: 'test', version: '0.0.0' },
    person ? { capabilities: { elicitation: { form: {} } } } : {},
  );
  if (person) {
    client.setRequestHandler(ElicitRequestSchema, (request) =>
      person({
        message: request.params.message,
        schema: 'requestedSchema' in request.params ? request.params.requestedSchema : undefined,
      }),
    );
  }
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  const call = async <T = Record<string, unknown>>(
    name: string,
    args: Record<string, unknown> = {},
  ) => {
    const result = await client.callTool({ name, arguments: args });
    return { ...result, data: result.structuredContent as T };
  };
  return { client, server, call };
};
