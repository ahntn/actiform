import { applyUpdater, isSameValue, type FieldRuntime } from './field-config';
import type { FieldContext, FieldSettings } from './types';

/** Returns the context changes for a new incoming value, or undefined for a no-op. */
export const nextValue = (
  runtime: FieldRuntime,
  context: FieldContext,
  incoming: unknown,
): Partial<FieldContext> | undefined => {
  const value = applyUpdater(runtime, incoming);
  if (isSameValue(runtime, context.inFlight, value)) {
    return undefined;
  }
  return {
    inFlight: value,
    isDirty: !isSameValue(runtime, value, context.defaultValue),
    isValidated: false,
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
  isValidated: false,
  hasValidated: false,
});
