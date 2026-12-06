import { getField, type FieldNode, type FormNode } from 'actiform';

/** A field by path, even one the agent cannot see. For tests that reach behind the tools. */
export const fieldAt = (form: FormNode, path: string): FieldNode => {
  const node = getField(form, path);
  if (node?.kind !== 'field') {
    throw new Error(`No field at "${path}".`);
  }
  return node;
};
