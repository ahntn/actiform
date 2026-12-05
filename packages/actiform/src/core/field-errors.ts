import type { FieldContext, FieldErrors } from './types';

export const withExternal = (errors: FieldErrors, external: string | undefined): FieldErrors => ({
  ...errors,
  external,
});

// External errors are left out: they do not stop a valid value from becoming current.
export const hasValidationError = (errors: FieldErrors): boolean =>
  [errors.sync, errors.async, errors.updater, errors.comparer, errors.reaction].some(
    (error) => error !== undefined,
  );

export const hasFunctionError = (errors: FieldErrors): boolean =>
  [errors.updater, errors.comparer, errors.reaction].some((error) => error !== undefined);

/** The errors a new validation run starts from: everything it does not recompute. */
export const keptForCheck = (errors: FieldErrors): FieldErrors => {
  const { external, updater, comparer, reaction } = errors;
  return { external, updater, comparer, reaction };
};

export const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Records that validation finished. Only a passing value is promoted to current. */
export const commitResult = (context: FieldContext): Partial<FieldContext> => {
  const { errors, inFlight, current } = context;
  return {
    current: hasValidationError(errors) ? current : inFlight,
    isPending: false,
    isValidated: true,
    hasValidated: true,
  };
};
