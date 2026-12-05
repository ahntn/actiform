export type ValidatorContext<TValue> = {
  defaultValue: TValue;
  dependencies: readonly unknown[];
};

/** Returned by a dependency reaction to leave the value alone. */
// Symbol.for, so the ESM and CJS builds loaded side by side agree on it.
export const KEEP: unique symbol = Symbol.for('actiform.keep');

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
  /** Runs when a dependency changes. The result is handled like a value set by code. */
  react?(dependencies: readonly unknown[], current: TValue): TValue | typeof KEEP;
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
  /** While true the field ignores change, set and blur. A shared flag, so locking is O(1). */
  isLocked?(): boolean;
};

export type FieldErrors = {
  sync?: string | undefined;
  async?: string | undefined;
  external?: string | undefined;
  // A user function that threw. While any is set, current does not move.
  updater?: string | undefined;
  comparer?: string | undefined;
  reaction?: string | undefined;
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
  /** Whether there is an edit that has not been checked yet. */
  isPending: boolean;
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
  /** Aborts a running check. The value is left unchecked. */
  | { type: 'cancel' }
  | { type: 'mount' }
  | { type: 'setError'; error: string }
  | { type: 'clearError' }
  | { type: 'dependency.changed' }
  | { type: 'dependency.removed' }
  | { type: 'reset' }
  | { type: 'hydrate'; value: unknown }
  // Raised by the machine itself, after the lock or the user's functions were consulted.
  | { type: 'internal.edited' }
  | { type: 'internal.check' }
  | { type: 'internal.equivalent' }
  | { type: 'internal.blur' }
  | { type: 'internal.revalidate' };
