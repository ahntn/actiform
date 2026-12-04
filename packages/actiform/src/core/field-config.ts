import { toErrorMessage } from './field-errors';
import type { FieldConfig, FieldOptions, FieldSettings, ValidationModes } from './types';

const DEFAULT_DEBOUNCE_MS = 300;
const DEFAULT_MODES: Required<ValidationModes> = { change: false, blur: true, mount: false };

export type FieldRuntime = {
  config: FieldConfig<unknown>;
  options: FieldOptions;
};

// Why a side table: functions passed through XState input or context would end up
// in snapshots. Keyed by actor, so entries are collected along with the actor.
const runtimes = new WeakMap<object, FieldRuntime>();

export const registerField = (actor: object, runtime: FieldRuntime): void => {
  runtimes.set(actor, runtime);
};

export const getRuntime = (actor: object): FieldRuntime => {
  const runtime = runtimes.get(actor);
  if (!runtime) {
    throw new Error('Field actors must be created with createField().');
  }
  return runtime;
};

export const getSettings = (config: FieldConfig<unknown>): FieldSettings => ({
  modes: { ...DEFAULT_MODES, ...config.validateOn },
  debounceMs: config.debounceMs ?? DEFAULT_DEBOUNCE_MS,
  hasAsync: config.validateAsync !== undefined,
});

export const isLocked = (runtime: FieldRuntime): boolean => runtime.options.isLocked?.() ?? false;

// A user function that throws must not kill the actor, so both helpers report it.
export const applyUpdater = (
  runtime: FieldRuntime,
  incoming: unknown,
): { value: unknown; error?: string } => {
  const { config } = runtime;
  try {
    return { value: config.updater ? config.updater(incoming) : incoming };
  } catch (error) {
    // The raw input is kept, so the input still shows what was typed.
    return { value: incoming, error: toErrorMessage(error) };
  }
};

export const compareValues = (
  runtime: FieldRuntime,
  a: unknown,
  b: unknown,
): { isSame: boolean; error?: string } => {
  const { config } = runtime;
  try {
    return { isSame: config.isEqual ? config.isEqual(a, b) : Object.is(a, b) };
  } catch (error) {
    return { isSame: false, error: toErrorMessage(error) };
  }
};
