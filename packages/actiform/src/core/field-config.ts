import type { FieldConfig, FieldOptions } from './types';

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

export const applyUpdater = (runtime: FieldRuntime, incoming: unknown): unknown => {
  const { config } = runtime;
  return config.updater ? config.updater(incoming) : incoming;
};

export const isSameValue = (runtime: FieldRuntime, a: unknown, b: unknown): boolean => {
  const { config } = runtime;
  return config.isEqual ? config.isEqual(a, b) : Object.is(a, b);
};
