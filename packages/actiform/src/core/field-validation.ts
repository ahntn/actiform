import type { FieldRuntime } from './field-config';
import type { FieldContext, ValidatorContext } from './types';

export const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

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
