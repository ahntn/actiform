import { useCallback } from 'react';

import type { AggregateErrors, AggregateSnapshot, Flags } from '../core/index';
import { shallowEqual } from './shallow-equal';
import { identity, subscribeTo, useSelection, type IsEqual, type Subscribe } from './use-selection';

/** Flags and own errors of an object or array. */
export type NodeState = {
  isMissing: boolean;
  errors: AggregateErrors;
  /** The node's own first message. Children's errors only show in isInvalid. */
  error: string | undefined;
  isInvalid: boolean;
  isDirty: boolean;
  isTouched: boolean;
  isChecking: boolean;
  isPending: boolean;
};

/** What the hooks need of an object or array. Loose, so that any typed node fits. */
export type Aggregate = {
  readonly kind: 'object' | 'array';
  readonly isDestroyed: boolean;
  getValue(): unknown;
  getSnapshot(): AggregateSnapshot;
  getFlags(): Flags;
  subscribe: Subscribe;
};

const MISSING_NODE: NodeState = {
  isMissing: true,
  errors: {},
  error: undefined,
  isInvalid: false,
  isDirty: false,
  isTouched: false,
  isChecking: false,
  isPending: false,
};

const views = new WeakMap<AggregateSnapshot, NodeState>();
// As for fields: a check that changes no message must not change the object.
const lastErrors = new WeakMap<Aggregate, AggregateErrors>();

const readState = (node: Aggregate | undefined): NodeState => {
  if (!node || node.isDestroyed) {
    return MISSING_NODE;
  }
  const snapshot = node.getSnapshot();
  let view = views.get(snapshot);
  if (!view) {
    const last = lastErrors.get(node);
    const next = snapshot.context.errors;
    const errors = last && shallowEqual(last, next) ? last : next;
    lastErrors.set(node, errors);
    const flags = node.getFlags();
    view = {
      isMissing: false,
      errors,
      error: errors.sync ?? errors.async ?? errors.external,
      isInvalid: flags.invalid,
      isDirty: flags.dirty,
      isTouched: flags.touched,
      isChecking: flags.checking,
      isPending: flags.pending,
    };
    views.set(snapshot, view);
  }
  return view;
};

type UseNodeState = {
  (node: Aggregate | undefined): NodeState;
  <TSelected>(
    node: Aggregate | undefined,
    selector: (state: NodeState) => TSelected,
    isEqual?: IsEqual<TSelected>,
  ): TSelected;
};

const useNodeStateImplementation = (
  node: Aggregate | undefined,
  selector: (state: NodeState) => unknown = identity,
  isEqual: IsEqual<unknown> = shallowEqual,
): unknown => {
  const subscribe = useCallback((listener: () => void) => subscribeTo(node, listener), [node]);
  const read = useCallback(() => readState(node), [node]);
  return useSelection(subscribe, read, selector, isEqual);
};

export const useNodeState = useNodeStateImplementation as UseNodeState;
