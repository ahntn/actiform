import type { FieldErrors, FieldNode, FieldSnapshot } from '../core/index';
import { shallowEqual } from './shallow-equal';

type Common = {
  errors: FieldErrors;
  /** The first message there is: user functions, then validators, then external. */
  error: string | undefined;
  isInvalid: boolean;
  isDirty: boolean;
  isTouched: boolean;
  isChecking: boolean;
  isPending: boolean;
};

/** What a selector sees. `value` is what the input shows, `current` the validated one. */
export type FieldState<TValue = unknown> = Common &
  (
    | { isMissing: false; value: TValue; current: TValue }
    | { isMissing: true; value: undefined; current: undefined }
  );

export const firstError = (errors: FieldErrors): string | undefined =>
  errors.updater ??
  errors.comparer ??
  errors.reaction ??
  errors.sync ??
  errors.async ??
  errors.external;

export const MISSING_FIELD: FieldState<never> = {
  isMissing: true,
  value: undefined,
  current: undefined,
  errors: {},
  error: undefined,
  isInvalid: false,
  isDirty: false,
  isTouched: false,
  isChecking: false,
  isPending: false,
};

// One view per snapshot, so reading twice gives the same object.
const views = new WeakMap<FieldSnapshot, FieldState>();

// A check writes a new errors object even when nothing in it changed. Keeping the old one
// stops a submit from re-rendering every field.
const lastErrors = new WeakMap<object, FieldErrors>();

const keepErrors = (node: object, next: FieldErrors): FieldErrors => {
  const last = lastErrors.get(node);
  if (last && shallowEqual(last, next)) {
    return last;
  }
  lastErrors.set(node, next);
  return next;
};

export const readField = <TValue>(node: FieldNode<TValue> | undefined): FieldState<TValue> => {
  if (!node || node.isDestroyed) {
    return MISSING_FIELD;
  }
  const snapshot = node.getSnapshot();
  let view = views.get(snapshot);
  if (!view) {
    const { context } = snapshot;
    const flags = node.getFlags();
    const errors = keepErrors(node, context.errors);
    view = {
      isMissing: false,
      value: context.inFlight,
      current: context.current,
      errors,
      error: firstError(errors),
      isInvalid: flags.invalid,
      isDirty: flags.dirty,
      isTouched: flags.touched,
      isChecking: flags.checking,
      isPending: flags.pending,
    };
    views.set(snapshot, view);
  }
  // The snapshot is untyped; the node's definition is what fixes the value type.
  return view as FieldState<TValue>;
};
