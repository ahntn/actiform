import { useCallback, useSyncExternalStore } from 'react';

import { getField, type AnyNode, type PathNode } from '../core/index';

type Parent = { readonly kind: 'object' | 'array' };

/** The live nodes along a path, starting at `from`. Stops at the first one missing. */
const walk = (from: AnyNode, segments: readonly string[]): AnyNode[] => {
  const chain = [from];
  for (const segment of segments) {
    const last = chain.at(-1);
    const next = last && last.kind !== 'field' ? getField(last, segment) : undefined;
    if (!next || next.isDestroyed) {
      break;
    }
    chain.push(next);
  }
  return chain;
};

/**
 * Only arrays change which node a path leads to. The target is watched too, so that
 * destroying it is heard even with no array above.
 */
const watchPath = (
  from: AnyNode,
  segments: readonly string[],
  listener: () => void,
): (() => void) => {
  let chain: AnyNode[] = [];
  let stops: (() => void)[] = [];
  const stop = () => {
    stops.forEach((unsubscribe) => {
      unsubscribe();
    });
    stops = [];
  };
  const follow = (): void => {
    const next = walk(from, segments);
    if (next.length === chain.length && next.every((node, i) => node === chain[i])) {
      return;
    }
    stop();
    // Set before subscribing: a destroyed node calls back at once.
    chain = next;
    stops = next
      .filter((node, i) => node.kind === 'array' || i === segments.length)
      .map((node) =>
        node.subscribe(() => {
          follow();
          listener();
        }),
      );
  };
  follow();
  return stop;
};

/**
 * Looks a node up by path, as getField does, and re-renders when it appears, goes away
 * or is replaced. Use it when a component has no node to be handed, such as a row that
 * may not exist yet.
 */
export const useNode = <TNode extends Parent, TPath extends string>(
  from: TNode,
  path: TPath,
): PathNode<TNode, TPath> | undefined => {
  const subscribe = useCallback(
    (listener: () => void) => watchPath(from as unknown as AnyNode, path.split('.'), listener),
    [from, path],
  );
  const read = useCallback(() => {
    const segments = path.split('.');
    const chain = walk(from as unknown as AnyNode, segments);
    return chain.length === segments.length + 1 ? chain.at(-1) : undefined;
  }, [from, path]);
  return useSyncExternalStore(subscribe, read, read) as PathNode<TNode, TPath> | undefined;
};
