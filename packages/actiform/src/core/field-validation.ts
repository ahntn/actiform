import { fromPromise } from 'xstate';

import { getRuntime, type FieldRuntime } from './field-config';
import { toErrorMessage } from './field-errors';
import { KEEP, type FieldContext, type ValidatorContext } from './types';

export const getValidatorContext = (
  runtime: FieldRuntime,
  defaultValue: unknown,
): ValidatorContext<unknown> => ({
  defaultValue,
  dependencies: runtime.options.getDependencies?.() ?? [],
});

export const runSyncValidator = (
  runtime: FieldRuntime,
  context: FieldContext,
): string | undefined => {
  const { inFlight, defaultValue } = context;
  try {
    return runtime.config.validate?.(inFlight, getValidatorContext(runtime, defaultValue));
  } catch (error) {
    // A throwing validator must not kill the actor, and must not let the value pass.
    return toErrorMessage(error);
  }
};

export const runReaction = (
  runtime: FieldRuntime,
  current: unknown,
): { result: unknown; error?: string } => {
  const { config, options } = runtime;
  try {
    return {
      result: config.react ? config.react(options.getDependencies?.() ?? [], current) : KEEP,
    };
  } catch (error) {
    return { result: KEEP, error: toErrorMessage(error) };
  }
};

// Only values and the field's actor ref go in: this input is stored in the snapshot.
type AsyncInput = { field: object; value: unknown; defaultValue: unknown };

// XState aborts the signal and ignores the result once this actor is stopped, which
// is what cancels a check when the value changes.
export const asyncValidator = fromPromise<string | undefined, AsyncInput>(async (scope) => {
  const { input, signal } = scope;
  const runtime = getRuntime(input.field);
  const context = getValidatorContext(runtime, input.defaultValue);
  return runtime.config.validateAsync?.(input.value, { ...context, signal });
});
