// Symbol.for, so the ESM and CJS builds loaded side by side agree on it.
const BRAND = Symbol.for('actiform.submit-error');

export type SubmitErrorDetails = {
  /** Messages by absolute path, such as `items.0.qty`. */
  fields?: Readonly<Record<string, string>>;
  /** The form-level message. */
  form?: string;
};

/** Thrown by a submit handler to put server errors on the form and its fields. */
export class SubmitError extends Error {
  readonly [BRAND] = true;
  readonly details: SubmitErrorDetails;

  constructor(details: SubmitErrorDetails) {
    super(details.form ?? 'Submit failed.');
    this.name = 'SubmitError';
    this.details = details;
  }
}

export const isSubmitError = (error: unknown): error is SubmitError =>
  typeof error === 'object' && error !== null && BRAND in error;
