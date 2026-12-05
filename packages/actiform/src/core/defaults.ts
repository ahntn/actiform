import type { AnyDef } from './definition-types';
import type { Seed } from './node';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const seedFor = (seed: Seed | undefined, key: string): Seed | undefined =>
  seed && isRecord(seed.value) && Object.hasOwn(seed.value, key)
    ? { value: seed.value[key], isHydrated: seed.isHydrated }
    : undefined;

export const rowSeeds = (values: readonly unknown[], isHydrated: boolean): Seed[] =>
  values.map((value) => ({ value, isHydrated }));

/** The value a node would have if it were created now. Used for nodes that do not exist yet. */
export const composeDefault = (def: AnyDef, seed?: Seed): unknown => {
  if (def.kind === 'object') {
    return Object.fromEntries(
      Object.entries(def.shape).map(([key, child]) => [
        key,
        composeDefault(child, seedFor(seed, key)),
      ]),
    );
  }
  if (def.kind === 'array') {
    const seeds =
      seed && Array.isArray(seed.value)
        ? rowSeeds(seed.value, seed.isHydrated)
        : rowSeeds(def.defaultRows, false);
    return seeds.map((row) => composeDefault(def.item as AnyDef, row));
  }
  if (!seed) {
    return def.config.default;
  }
  if (!seed.isHydrated || !def.config.updater) {
    return seed.value;
  }
  try {
    return def.config.updater(seed.value);
  } catch {
    // The same as a created field, where a throwing updater leaves the values alone.
    return def.config.default;
  }
};
