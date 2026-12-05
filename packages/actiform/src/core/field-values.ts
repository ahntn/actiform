import { applyUpdater, compareValues, type FieldRuntime } from './field-config';
import { hasFunctionError } from './field-errors';
import type { FieldContext, FieldSettings } from './types';

export type ValueUpdate = {
  changes: Partial<FieldContext>;
  /** The comparer calls it the same value, so no new validation is needed. */
  isEquivalent: boolean;
};

/** Returns what a new incoming value changes, or undefined when there is nothing to do. */
export const nextValue = (
  runtime: FieldRuntime,
  context: FieldContext,
  incoming: unknown,
): ValueUpdate | undefined => {
  const { inFlight, current, defaultValue, errors } = context;
  const updated = applyUpdater(runtime, incoming);
  const { value } = updated;
  // After a failed function even an identical value is worth another look.
  const hadFailure = hasFunctionError(errors);
  if (Object.is(value, inFlight) && !hadFailure && updated.error === undefined) {
    return undefined;
  }
  const previous = compareValues(runtime, inFlight, value);
  const baseline = compareValues(runtime, value, defaultValue);
  const comparerError = previous.error ?? baseline.error;
  const isDirty = !baseline.isSame;
  const failed = updated.error !== undefined || comparerError !== undefined;
  if (previous.isSame && !failed && !hadFailure) {
    // Current follows only if it was this value, never over a value that failed.
    const next = Object.is(current, inFlight) ? value : current;
    return { changes: { inFlight: value, current: next, isDirty }, isEquivalent: true };
  }
  return {
    changes: {
      inFlight: value,
      isDirty,
      isValidated: false,
      isPending: true,
      // A server error describes the old value, and old failures no longer apply.
      errors: {
        ...errors,
        external: undefined,
        updater: updated.error,
        comparer: comparerError,
        reaction: undefined,
      },
    },
    isEquivalent: false,
  };
};

/** Hydrates the field. If the updater throws, the three values stay as they were. */
export const hydrated = (
  runtime: FieldRuntime,
  context: FieldContext,
  incoming: unknown,
): FieldContext => {
  const { value, error } = applyUpdater(runtime, incoming);
  if (error === undefined) {
    return pristine(value, context.settings);
  }
  return {
    ...context,
    errors: { updater: error },
    isPending: false,
    isValidated: false,
    hasValidated: false,
  };
};

/** A fresh, unvalidated field whose three values all equal `value`. */
export const pristine = (value: unknown, settings: FieldSettings): FieldContext => ({
  settings,
  defaultValue: value,
  inFlight: value,
  current: value,
  errors: {},
  isDirty: false,
  isPending: false,
  isValidated: false,
  hasValidated: false,
});
