import type { InternalNode } from './node';
import { getField } from './paths';
import type { SubmitErrorDetails } from './submit-error';

const findNode = (root: InternalNode, path: string): InternalNode | undefined => {
  try {
    const from = root as InternalNode & { kind: 'object' };
    return getField(from, path) as unknown as InternalNode | undefined;
  } catch {
    // Creating the node can find a dependency loop. The message must still be shown.
    return undefined;
  }
};

/** Puts each message on its node. Returns the form-level error, unplaced messages included. */
export const applyServerErrors = (
  root: InternalNode,
  details: SubmitErrorDetails,
): string | undefined => {
  const unplaced = details.form === undefined ? [] : [details.form];
  for (const [path, error] of Object.entries(details.fields ?? {})) {
    const node = findNode(root, path);
    if (node) {
      node.send({ type: 'setError', error } as { type: string });
    } else {
      unplaced.push(error);
    }
  }
  return unplaced.length > 0 ? unplaced.join('; ') : undefined;
};
