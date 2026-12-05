import { useCallback, useMemo } from 'react';

import type { FieldNode } from '../core/index';
import { readField, type FieldState } from './field-state';
import { shallowEqual } from './shallow-equal';
import { identity, subscribeTo, useSelection, type IsEqual } from './use-selection';

/** Stable for one node. Each does nothing while the field is missing or locked. */
export type FieldActions<TValue> = {
  onChange: (value: TValue) => void;
  onBlur: () => void;
  /** Like a value set by code: validated at once. */
  setValue: (value: TValue) => void;
};

export type FieldBinding<TValue> = FieldState<TValue> & FieldActions<TValue>;

type UseField = {
  <TValue>(node: FieldNode<TValue> | undefined): FieldBinding<TValue>;
  <TValue, TSelected>(
    node: FieldNode<TValue> | undefined,
    selector: (state: FieldState<TValue>) => TSelected,
    isEqual?: IsEqual<TSelected>,
  ): TSelected;
};

const useFieldImplementation = (
  node: FieldNode | undefined,
  selector: (state: FieldState) => unknown = identity,
  isEqual: IsEqual<unknown> = shallowEqual,
): unknown => {
  const subscribe = useCallback((listener: () => void) => subscribeTo(node, listener), [node]);
  const read = useCallback(() => readField(node), [node]);
  const selected = useSelection(subscribe, read, selector, isEqual);
  const actions = useMemo(
    (): FieldActions<unknown> => ({
      onChange: (value) => node?.send({ type: 'change', value }),
      onBlur: () => node?.send({ type: 'blur' }),
      setValue: (value) => node?.send({ type: 'set', value }),
    }),
    [node],
  );
  const isWhole = selector === identity;
  return useMemo(
    () => (isWhole ? { ...(selected as FieldState), ...actions } : selected),
    [isWhole, selected, actions],
  );
};

/**
 * Binds a component to one field. Without a selector, returns the whole state and the
 * actions. With one, returns the selection and re-renders only when it changes.
 */
export const useField = useFieldImplementation as UseField;
