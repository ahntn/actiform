import { getField, type AnyDef, type FieldNode, type ObjectDef } from 'actiform';

import { randomUUID } from 'node:crypto';

import type { Approver } from './approval';
import type { FieldMeta, FormSpec } from './spec';

export type FieldEntry = { path: string; meta: FieldMeta; node: FieldNode };

/** A frozen request to submit, waiting for a person. Single use. */
export type Pending = {
  readonly id: string;
  /** Of everything that would be submitted. The person approves this and nothing else. */
  readonly digest: string;
  readonly expiresAt: number;
  /** True while a person is being asked, so a second ask cannot start. */
  approving: boolean;
};

export type SessionOptions = {
  /** Decides whether a submit may go ahead. Without one, nothing can be submitted. */
  approve?: Approver;
  /** How long a pending submission lives. Defaults to 10 minutes. */
  ttlMs?: number;
  now?: () => number;
};

export type Session = {
  readonly spec: FormSpec;
  readonly fields: readonly FieldEntry[];
  /** Only a declared path. Anything else, including inherited names, is undefined. */
  find(path: string): FieldEntry | undefined;
  readonly settleTimeoutMs: number;
  readonly approve: Approver;
  readonly ttlMs: number;
  readonly now: () => number;
  readonly newId: () => string;
  readonly state: { pending: Pending | null };
};

// Walks the definition, not the actors, so checking a path creates nothing.
const checkPath = (root: ObjectDef, path: string): void => {
  let def: AnyDef = root;
  for (const segment of path.split('.')) {
    if (def.kind !== 'object') {
      throw new Error(`Field "${path}": "${segment}" is below a ${def.kind}, which has no keys.`);
    }
    const next: AnyDef | undefined = def.shape[segment];
    if (!next) {
      throw new Error(`Field "${path}" is not in the form: no "${segment}".`);
    }
    if (next.kind === 'array') {
      throw new Error(`Field "${path}" is in an array. Arrays are not supported yet.`);
    }
    def = next;
  }
  if (def.kind !== 'field') {
    throw new Error(`Field "${path}" is an ${def.kind}, not a field. List its fields instead.`);
  }
};

/** Checks the spec once at startup, so a typo fails fast instead of in front of an agent. */
export const createSession = (spec: FormSpec, options: SessionOptions = {}): Session => {
  const fields = Object.entries(spec.fields).map(([path, meta]) => {
    checkPath(spec.form.definition, path);
    const node = getField(spec.form, path);
    if (node?.kind !== 'field') {
      throw new Error(`Field "${path}" could not be opened.`);
    }
    return { path, meta, node };
  });
  const byPath = new Map(fields.map((entry) => [entry.path, entry]));
  return {
    spec,
    fields,
    find: (path) => byPath.get(path),
    settleTimeoutMs: spec.settleTimeoutMs ?? 10_000,
    approve: options.approve ?? (() => Promise.resolve('unavailable')),
    ttlMs: options.ttlMs ?? 10 * 60_000,
    now: options.now ?? Date.now,
    newId: randomUUID,
    state: { pending: null },
  };
};
