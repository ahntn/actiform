import type { FieldContext, FieldErrors } from './types';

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
