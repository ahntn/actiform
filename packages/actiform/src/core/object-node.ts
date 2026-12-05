import {
  createAggregateActor,
  getAggregateFlags,
  sendError,
  sharedMembers,
} from './aggregate-node';
import type { AnyDef, ObjectDef } from './definition-types';
import { composeDefault, isRecord, seedFor } from './defaults';
import { hasReaction } from './has-reaction';
import {
  announceRestore,
  attachOrDiscard,
  isOrphan,
  trackFlags,
  type FormEnv,
  type InternalAggregate,
  type InternalNode,
  type Position,
  type Seed,
} from './node';
import type { AggregateCommand } from './node-types';

export type ObjectInternal = InternalAggregate & {
  readonly definition: ObjectDef;
  child(key: string): InternalNode;
  getSnapshot(): unknown;
};

export const createObjectNode = (
  env: FormEnv,
  def: ObjectDef,
  position: Position,
  seed?: Seed,
): ObjectInternal => {
  const shape = new Map<string, AnyDef>(Object.entries(def.shape));
  const children = new Map<string, InternalNode>();
  // Starting values for children that do not exist yet. Dropped once a child does.
  const seeds = new Map<string, Seed>();
  for (const key of shape.keys()) {
    const childSeed = seedFor(seed, key);
    if (childSeed) {
      seeds.set(key, childSeed);
    }
  }

  const getValue = () =>
    Object.fromEntries(
      [...shape].map(([key, childDef]) => {
        const created = children.get(key);
        return [key, created ? created.getValue() : composeDefault(childDef, seeds.get(key))];
      }),
    );
  const actor = createAggregateActor({ env, options: def.options, uids: [], getValue });

  const child = (key: string): InternalNode => {
    const existing = children.get(key);
    if (existing) {
      return existing;
    }
    const childDef = shape.get(key);
    if (!childDef) {
      throw new Error(`There is no "${key}" in this object's definition.`);
    }
    const created = env.createNode(childDef, { parent: node, key }, seeds.get(key));
    // In the map before attach, so a dependency that leads back here finds this child.
    children.set(key, created);
    if (isOrphan(node, created)) {
      return created;
    }
    attachOrDiscard(created, () => children.delete(key));
    seeds.delete(key);
    // After attach, so the child's own commit listener runs before this one: a parent
    // must hear of a new value before it hears that the check is over.
    trackFlags(env, created, (delta) => {
      actor.send({ type: 'children', delta });
    });
    return created;
  };

  const hydrate = (value: unknown) => {
    for (const [key, childValue] of Object.entries(isRecord(value) ? value : {})) {
      const childDef = shape.get(key);
      if (!childDef) {
        continue;
      }
      // A missing field only needs the seed. Anything else is created and hydrated.
      if (childDef.kind === 'field' && !children.has(key)) {
        seeds.set(key, { value: childValue, isHydrated: true });
      } else {
        child(key).send({ type: 'hydrate', value: childValue });
      }
    }
  };

  const send = (command: AggregateCommand) => {
    if (node.isDestroyed || sendError(actor, command)) {
      return;
    }
    const isRestore = command.type === 'reset' || command.type === 'hydrate';
    if (isRestore && env.isLocked() && !env.isRestoring()) {
      return;
    }
    if (command.type === 'validate') {
      // Every declared child, so that nothing goes unchecked for being unseen.
      for (const key of shape.keys()) {
        child(key).send(command);
      }
      actor.send(command);
      return;
    }
    if (command.type === 'set') {
      if (env.isLocked() || !isRecord(command.value)) {
        return;
      }
      for (const [key, value] of Object.entries(command.value)) {
        if (shape.has(key)) {
          child(key).send({ type: 'set', value });
        }
      }
      return;
    }
    env.restore(() => {
      if (command.type === 'hydrate') {
        hydrate(command.value);
      } else {
        for (const created of children.values()) {
          created.send(command);
        }
      }
      actor.send({ type: 'restore' });
    });
    announceRestore(env, node);
  };

  const node: ObjectInternal = {
    ...sharedMembers(env, actor, () => node),
    kind: 'object',
    definition: def,
    position,
    getValue,
    getFlags: () => getAggregateFlags(actor, false),
    send,
    child,
    attach: () => {
      for (const [key, childDef] of shape) {
        if (hasReaction(childDef)) {
          child(key);
        }
      }
    },
    lookup: (segment) => (shape.has(segment) ? child(segment) : undefined),
    createdChildren: () =>
      [...shape.keys()].flatMap((key): [string, InternalNode][] => {
        const created = children.get(key);
        return created ? [[key, created]] : [];
      }),
    cancelChecks: () => {
      actor.send({ type: 'cancel' });
      for (const created of children.values()) {
        created.cancelChecks();
      }
    },
    clearExternalErrors: () => {
      actor.send({ type: 'clearError' });
      for (const created of children.values()) {
        created.clearExternalErrors();
      }
    },
    destroy: () => {
      node.isDestroyed = true;
      for (const created of children.values()) {
        created.destroy();
      }
      env.graph.remove(node);
      actor.stop();
    },
  };
  return node;
};
