import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

export type Subscribe = (listener: () => void) => () => void;
export type IsEqual<T> = (a: T, b: T) => boolean;

export const identity = <T>(value: T): T => value;

/**
 * useSyncExternalStore with a selector. `getSource` must return the same value until
 * something changes. The selection is cached per source, so a selector that builds a new
 * object cannot loop, and an equal selection keeps its old identity, so no re-render.
 */
export const useSelection = <TSource, TSelected>(
  subscribe: Subscribe,
  getSource: () => TSource,
  select: (source: TSource) => TSelected,
  isEqual: IsEqual<TSelected>,
): TSelected => {
  // What is on screen, so a new inline selector can still return the old identity.
  const shown = useRef<{ value: TSelected }>(undefined);
  const getSelection = useMemo(() => {
    let memo: { source: TSource; value: TSelected } | undefined;
    return (): TSelected => {
      const source = getSource();
      if (memo && Object.is(memo.source, source)) {
        return memo.value;
      }
      const next = select(source);
      const previous = memo ?? shown.current;
      const value = previous && isEqual(previous.value, next) ? previous.value : next;
      memo = { source, value };
      return value;
    };
  }, [getSource, select, isEqual]);
  const selected = useSyncExternalStore(subscribe, getSelection, getSelection);
  useEffect(() => {
    shown.current = { value: selected };
  }, [selected]);
  return selected;
};

/** Subscribes to a node, or to nothing while there is none. */
export const subscribeTo = (
  target: { subscribe: Subscribe } | undefined,
  listener: () => void,
): (() => void) => target?.subscribe(listener) ?? (() => undefined);
