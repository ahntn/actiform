#!/usr/bin/env node
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { createTripSpec } from './demo/trip-form';
import { createFormServer, VERSION } from './server';
import type { FormSpec } from './spec';

const USAGE = `actiform-mcp ${VERSION}

Serves one actiform form to an AI agent over stdio. A person approves any submit.

Usage:
  actiform-mcp --demo               Serve the built-in trip booking form
  actiform-mcp --form <module>      Serve the form a module exports as its default

The module's default export is a FormSpec: { form, title, fields, onSubmit }.
The module is run as code, so only name one you trust.
`;

// stdout carries the protocol, so everything a person should read goes to stderr.
const say = (text: string) => process.stderr.write(`${text}\n`);

const loadSpec = async (path: string): Promise<FormSpec> => {
  const loaded = (await import(pathToFileURL(resolve(path)).href)) as { default?: unknown };
  const spec = loaded.default as Partial<FormSpec> | undefined;
  if (!spec?.form || typeof spec.onSubmit !== 'function' || !spec.fields || !spec.title) {
    throw new Error(
      `${path} must export a FormSpec as its default: form, title, fields, onSubmit.`,
    );
  }
  return spec as FormSpec;
};

const main = async (): Promise<void> => {
  const { values } = parseArgs({
    options: {
      demo: { type: 'boolean' },
      form: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help === true || (values.demo !== true && values.form === undefined)) {
    say(USAGE);
    process.exitCode = values.help === true ? 0 : 1;
    return;
  }
  const spec = values.form === undefined ? createTripSpec() : await loadSpec(values.form);
  // Throws on a bad field path, before any agent connects.
  const server = createFormServer(spec);
  await server.connect(new StdioServerTransport());
  say(`actiform-mcp: serving "${spec.title}" (${String(Object.keys(spec.fields).length)} fields)`);
};

main().catch((error: unknown) => {
  // The message names a file or a field path, never a field value.
  say(`actiform-mcp: ${error instanceof Error ? error.message : 'failed to start'}`);
  process.exitCode = 1;
});
