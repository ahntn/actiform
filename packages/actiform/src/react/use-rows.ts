import { useCallback, useSyncExternalStore } from 'react';

import type { ArrayNode, Row } from '../core/index';
import { subscribeTo } from './use-selection';

const NO_ROWS: readonly never[] = [];

// rows() builds new objects on each call. The uid list is replaced only by a row
// operation, so it is the cache key.
const cache = new WeakMap<readonly string[], readonly Row<unknown>[]>();

const readRows = <TItem>(node: ArrayNode<TItem> | undefined): readonly Row<TItem>[] => {
  if (!node || node.isDestroyed) {
    return NO_ROWS;
  }
  const { uids } = node.getSnapshot().context;
  let rows = cache.get(uids) as readonly Row<TItem>[] | undefined;
  if (!rows) {
    rows = node.rows();
    cache.set(uids, rows);
  }
  return rows;
};

/** The rows of an array, the same list until rows are added, removed or reordered. */
export const useRows = <TItem>(node: ArrayNode<TItem> | undefined): readonly Row<TItem>[] => {
  const subscribe = useCallback((listener: () => void) => subscribeTo(node, listener), [node]);
  const read = useCallback(() => readRows(node), [node]);
  return useSyncExternalStore(subscribe, read, read);
};
