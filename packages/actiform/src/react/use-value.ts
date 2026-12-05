import { useCallback } from 'react';

import type { AggregateSnapshot } from '../core/index';
import { shallowEqual } from './shallow-equal';
import type { Aggregate } from './use-node-state';
import { identity, subscribeTo, useSelection, type IsEqual } from './use-selection';

type ValueOfNode<TNode extends Aggregate> = ReturnType<TNode['getValue']>;

// Composing a value costs O(n), so it is done once per snapshot however many read it.
const values = new WeakMap<AggregateSnapshot, { value: unknown }>();

const readValue = (node: Aggregate | undefined): unknown => {
  if (!node || node.isDestroyed) {
    return undefined;
  }
  const snapshot = node.getSnapshot();
  let entry = values.get(snapshot);
  if (!entry) {
    entry = { value: node.getValue() };
    values.set(snapshot, entry);
  }
  return entry.value;
};

type UseValue = {
  <TNode extends Aggregate>(node: TNode | undefined): ValueOfNode<TNode> | undefined;
  <TNode extends Aggregate, TSelected>(
    node: TNode | undefined,
    selector: (value: ValueOfNode<TNode> | undefined) => TSelected,
    isEqual?: IsEqual<TSelected>,
  ): TSelected;
};

const useValueImplementation = (
  node: Aggregate | undefined,
  selector: (value: unknown) => unknown = identity,
  isEqual: IsEqual<unknown> = shallowEqual,
): unknown => {
  const subscribe = useCallback((listener: () => void) => subscribeTo(node, listener), [node]);
  const read = useCallback(() => readValue(node), [node]);
  return useSelection(subscribe, read, selector, isEqual);
};

/**
 * The composed current value of an object or array. It composes the whole subtree after
 * each change below, so use it where that cost is wanted.
 */
export const useValue = useValueImplementation as UseValue;
