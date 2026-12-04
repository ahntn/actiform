export type ValidatorContext<TValue> = {
  defaultValue: TValue;
  dependencies: readonly unknown[];
};

// Functions are written with method syntax on purpose: it lets a FieldConfig<number>
// be stored as a FieldConfig<unknown> by the one shared machine without a cast.
export type FieldConfig<TValue> = {
  default: TValue;
  /** Preprocesses incoming values, such as parsing or trimming. */
  updater?(incoming: unknown): TValue;
  /** Decides whether two values are equal. Defaults to Object.is. */
  isEqual?(a: TValue, b: TValue): boolean;
  /** Returns an error message, or undefined when the value is fine. */
  validate?(value: TValue, context: ValidatorContext<TValue>): string | undefined;
};

/** Wiring supplied by whoever owns the field (later, the form). */
export type FieldOptions = {
  getDependencies?(): readonly unknown[];
};

export type FieldErrors = {
  sync?: string | undefined;
};

/** Snapshot data. Values and flags only, never functions, so it stays serialisable. */
export type FieldContext = {
  defaultValue: unknown;
  inFlight: unknown;
  current: unknown;
  errors: FieldErrors;
  isDirty: boolean;
  /** Whether the present in-flight value has a validation result. */
  isValidated: boolean;
  /** Whether any validation has finished since the field was created or restored. */
  hasValidated: boolean;
};

export type FieldEvent =
  | { type: 'change'; value: unknown }
  | { type: 'set'; value: unknown }
  | { type: 'validate' }
  | { type: 'reset' }
  | { type: 'hydrate'; value: unknown }
  // Raised by the machine itself once a new value has been stored.
  | { type: 'internal.edited' }
  | { type: 'internal.check' };
