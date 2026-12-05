import type { InternalAggregate, InternalNode } from './node';

/**
 * The first invalid node in definition and row order, as a dotted path. An invalid child
 * wins over its parent's own error. Walks invalid branches only.
 */
export const findInvalidPath = (node: InternalNode, path = ''): string | undefined => {
  if (!node.getFlags().invalid) {
    return undefined;
  }
  if (node.kind !== 'field') {
    for (const [key, child] of (node as InternalAggregate).createdChildren()) {
      const found = findInvalidPath(child, path === '' ? key : `${path}.${key}`);
      if (found !== undefined) {
        return found;
      }
    }
  }
  return path;
};
