export type ValidatorContext<TValue> = {
  defaultValue: TValue;
  dependencies: readonly unknown[];
};

export type ValidationModes = {
  /** After typing pauses for `debounceMs`. Off by default. */
  change?: boolean;
  /** When the input loses focus. On by default. */
  blur?: boolean;
  /** Once, when the field is created. Off by default. */
  mount?: boolean;
};

export type AsyncValidatorContext<TValue> = ValidatorContext<TValue> & {
  /** Aborted when the value being checked is replaced. */
  signal: AbortSignal;
};

// Functions are written with method syntax on purpose: it lets a FieldConfig<number>
// be stored as a FieldConfig<unknown> by the one shared machine without a cast.
export type FieldConfig<TValue> = {
  default: TValue;
  validateOn?: ValidationModes;
  /** Used by the change mode only. Defaults to 300. */
  debounceMs?: number;
  /** Preprocesses incoming values, such as parsing or trimming. */
  updater?(incoming: unknown): TValue;
  /** Decides whether two values are equal. Defaults to Object.is. */
  isEqual?(a: TValue, b: TValue): boolean;
  /** Returns an error message, or undefined when the value is fine. */
  validate?(value: TValue, context: ValidatorContext<TValue>): string | undefined;
  /** Runs after the sync validator passes. A rejection counts as a failure. */
  validateAsync?(
    value: TValue,
    context: AsyncValidatorContext<TValue>,
  ): Promise<string | undefined>;
};

/** Wiring supplied by whoever owns the field (later, the form). */
export type FieldOptions = {
  getDependencies?(): readonly unknown[];
};

export type FieldErrors = {
  sync?: string | undefined;
  async?: string | undefined;
};

/** When this field validates. Plain data, so guards can read it from context. */
export type FieldSettings = {
  modes: Required<ValidationModes>;
  debounceMs: number;
  hasAsync: boolean;
};

/** Snapshot data. Values and flags only, never functions, so it stays serialisable. */
export type FieldContext = {
  settings: FieldSettings;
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
  | { type: 'blur' }
  | { type: 'validate' }
  | { type: 'mount' }
  | { type: 'reset' }
  | { type: 'hydrate'; value: unknown }
  // Raised by the machine itself once a new value has been stored.
  | { type: 'internal.edited' }
  | { type: 'internal.check' };
