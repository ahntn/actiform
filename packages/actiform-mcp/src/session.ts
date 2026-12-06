import { getField, type AnyDef, type FieldNode, type ObjectDef } from 'actiform';

import type { FieldMeta, FormSpec } from './spec';

export type FieldEntry = { path: string; meta: FieldMeta; node: FieldNode };

export type Session = {
  readonly spec: FormSpec;
  readonly fields: readonly FieldEntry[];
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
export const createSession = (spec: FormSpec): Session => {
  const fields = Object.entries(spec.fields).map(([path, meta]) => {
    checkPath(spec.form.definition, path);
    const node = getField(spec.form, path);
    if (node?.kind !== 'field') {
      throw new Error(`Field "${path}" could not be opened.`);
    }
    return { path, meta, node };
  });
  return { spec, fields };
};
