import type { AnyDef } from './definition-types';

// Per definition, so the rows of one template are walked once.
const cache = new WeakMap<AnyDef, boolean>();

const search = (def: AnyDef): boolean => {
  if (def.kind === 'field') {
    return def.config.react !== undefined && def.dependsOn !== undefined;
  }
  const below = def.kind === 'object' ? Object.values(def.shape) : [def.item as AnyDef];
  return below.some(hasReaction);
};

/**
 * Whether this definition is, or holds, a field with a reaction. Such a node cannot wait
 * for its first access: it would miss changes, and submit would send a stale value.
 */
export const hasReaction = (def: AnyDef): boolean => {
  let found = cache.get(def);
  if (found === undefined) {
    found = search(def);
    cache.set(def, found);
  }
  return found;
};
