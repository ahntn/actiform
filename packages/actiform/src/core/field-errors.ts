import type { FieldContext, FieldErrors } from './types';

export const withExternal = (errors: FieldErrors, external: string | undefined): FieldErrors => ({
  ...errors,
  external,
});

// External errors are left out: they do not stop a valid value from becoming current.
export const hasValidationError = (errors: FieldErrors): boolean =>
  errors.sync !== undefined || errors.async !== undefined;

/** Records that validation finished. Only a passing value is promoted to current. */
export const commitResult = (context: FieldContext): Partial<FieldContext> => {
  const { errors, inFlight, current } = context;
  return {
    current: hasValidationError(errors) ? current : inFlight,
    isValidated: true,
    hasValidated: true,
  };
};
