import {
  createAggregateActor,
  getAggregateFlags,
  sendError,
  sharedMembers,
} from './aggregate-node';
import type { AnyDef, ArrayDef } from './definition-types';
import { composeDefault, rowSeeds } from './defaults';
import { isIndex } from './dependency-refs';
import { hasReaction } from './has-reaction';
import {
  announceCommit,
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

type InternalRow = { uid: string; node: InternalNode };

export type ArrayInternal = InternalAggregate & {
  readonly item: AnyDef;
  getSnapshot(): unknown;
  rows(): InternalRow[];
  child(index: number): InternalNode | undefined;
  append(value?: unknown): InternalRow | undefined;
  prepend(value?: unknown): InternalRow | undefined;
  insert(index: number, value?: unknown): InternalRow | undefined;
  remove(uid: string): void;
  move(from: number, to: number): void;
  swap(a: number, b: number): void;
  replace(values: readonly unknown[]): void;
};

/** The rows of one array: their ids, their nodes and the seeds of rows not created yet. */
const createRowStore = (env: FormEnv, def: ArrayDef, parent: () => InternalAggregate) => {
  const item = def.item as AnyDef; // builders only accept definitions
  const nodes = new Map<string, { node: InternalNode; untrack(): void }>();
  const seeds = new Map<string, Seed | undefined>();
  let lastUid = 0;
  return {
    add: (seed?: Seed): string => {
      lastUid += 1;
      const uid = `r${String(lastUid)}`;
      seeds.set(uid, seed);
      return uid;
    },
    get: (uid: string, report: Parameters<typeof trackFlags>[2]): InternalNode => {
      const existing = nodes.get(uid);
      if (existing) {
        return existing.node;
      }
      const node = env.createNode(item, { parent: parent(), key: uid }, seeds.get(uid));
      const entry = { node, untrack: (): void => undefined };
      // In the map before attach, so a dependency that leads back here finds this row.
      nodes.set(uid, entry);
      if (isOrphan(parent(), node)) {
        return node;
      }
      attachOrDiscard(node, () => nodes.delete(uid));
      seeds.delete(uid);
      // After attach, for the same reason as in object nodes.
      entry.untrack = trackFlags(env, node, report);
      return node;
    },
    valueOf: (uid: string): unknown => {
      const created = nodes.get(uid);
      return created ? created.node.getValue() : composeDefault(item, seeds.get(uid));
    },
    drop: (uid: string): void => {
      const created = nodes.get(uid);
      created?.untrack();
      created?.node.destroy();
      nodes.delete(uid);
      seeds.delete(uid);
    },
    peek: (uid: string): InternalNode | undefined => nodes.get(uid)?.node,
  };
};

const clamp = (index: number, length: number) => Math.max(0, Math.min(index, length));

export const createArrayNode = (
  env: FormEnv,
  def: ArrayDef,
  position: Position,
  seed?: Seed,
): ArrayInternal => {
  const store = createRowStore(env, def, () => node);
  // What reset rebuilds the rows from.
  let baseline =
    seed && Array.isArray(seed.value)
      ? rowSeeds(seed.value, seed.isHydrated)
      : rowSeeds(def.defaultRows, false);
  const initialUids = baseline.map(store.add);
  const actor = createAggregateActor({
    env,
    options: def.options,
    uids: initialUids,
    getValue: () => getUids().map(store.valueOf),
  });
  const getUids = (): readonly string[] => actor.getSnapshot().context.uids;

  const row = (uid: string) =>
    store.get(uid, (delta) => {
      actor.send({ type: 'children', delta });
    });

  /** Rows whose template reacts are created with the row, not on first access. */
  const createReactiveRows = () => {
    if (hasReaction(def.item as AnyDef)) {
      getUids().forEach(row);
    }
  };

  const createdChildren = () =>
    getUids().flatMap((uid, index): [string, InternalNode][] => {
      const created = store.peek(uid);
      return created ? [[String(index), created]] : [];
    });

  // Every user and code row operation ends here. reset and hydrate do not.
  const apply = (uids: readonly string[], isBaseline = false) => {
    const removed = getUids().filter((uid) => !uids.includes(uid));
    actor.send({ type: 'rows', uids, isBaseline });
    removed.forEach(store.drop);
    createReactiveRows();
    env.graph.structureChanged();
    announceChange();
    env.edited();
  };
  const announceChange = () => {
    actor.send({ type: 'committed' });
    announceCommit(env, node);
  };

  // reset and hydrate: every row is replaced, and nothing counts as a change.
  const restart = (next: Seed[]) => {
    env.restore(() => {
      baseline = next;
      const uids = next.map(store.add);
      const removed = getUids();
      actor.send({ type: 'rows', uids, isBaseline: true });
      removed.forEach(store.drop);
      actor.send({ type: 'restore' });
      createReactiveRows();
      env.graph.arrayRestored(node);
      env.graph.structureChanged();
    });
    announceRestore(env, node);
  };

  /** Row operations are ignored while the form is locked, and on a destroyed array. */
  const isFrozen = () => node.isDestroyed || env.isLocked();

  const insert = (index: number, value?: unknown): InternalRow | undefined => {
    if (isFrozen()) {
      return undefined;
    }
    const uid = store.add(value === undefined ? undefined : { value, isHydrated: false });
    const uids = [...getUids()];
    uids.splice(clamp(index, uids.length), 0, uid);
    apply(uids);
    return { uid, node: row(uid) };
  };

  const rearrange = (change: (uids: string[]) => void) => {
    if (isFrozen()) {
      return;
    }
    const uids = [...getUids()];
    change(uids);
    apply(uids);
  };

  const setRows = (values: readonly unknown[]) => {
    values.forEach((value, index) => {
      const uid = getUids()[index] ?? insert(index)?.uid;
      if (uid !== undefined) {
        row(uid).send({ type: 'set', value });
      }
    });
    if (getUids().length > values.length) {
      apply(getUids().slice(0, values.length));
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
      for (const uid of getUids()) {
        row(uid).send(command);
      }
      actor.send(command);
    } else if (command.type === 'reset') {
      restart([...baseline]);
    } else if (!('value' in command) || !Array.isArray(command.value)) {
      return;
    } else if (command.type === 'hydrate') {
      restart(rowSeeds(command.value, true));
    } else if (!env.isLocked()) {
      setRows(command.value);
    }
  };

  const isReordered = () => {
    const { uids, baselineUids } = actor.getSnapshot().context;
    return (
      uids !== baselineUids &&
      (uids.length !== baselineUids.length || uids.some((uid, i) => uid !== baselineUids[i]))
    );
  };

  const child = (index: number) => {
    const uid = getUids()[index];
    return uid === undefined ? undefined : row(uid);
  };

  const isValidIndex = (index: number) =>
    Number.isInteger(index) && index >= 0 && index < getUids().length;

  const node: ArrayInternal = {
    ...sharedMembers(env, actor, () => node),
    kind: 'array',
    item: def.item as AnyDef,
    position,
    getValue: () => getUids().map(store.valueOf),
    getFlags: () => getAggregateFlags(actor, isReordered()),
    send,
    attach: createReactiveRows,
    lookup: (segment) => (isIndex(segment) ? child(Number(segment)) : undefined),
    createdChildren,
    cancelChecks: () => {
      actor.send({ type: 'cancel' });
      for (const [, created] of createdChildren()) {
        created.cancelChecks();
      }
    },
    clearExternalErrors: () => {
      actor.send({ type: 'clearError' });
      for (const [, created] of createdChildren()) {
        created.clearExternalErrors();
      }
    },
    rows: () => getUids().map((uid) => ({ uid, node: row(uid) })),
    child,
    insert,
    append: (value) => insert(getUids().length, value),
    prepend: (value) => insert(0, value),
    remove: (uid) => {
      if (!isFrozen() && getUids().includes(uid)) {
        apply(getUids().filter((other) => other !== uid));
      }
    },
    move: (from, to) => {
      if (isValidIndex(from) && isValidIndex(to) && from !== to) {
        rearrange((uids) => {
          uids.splice(to, 0, ...uids.splice(from, 1));
        });
      }
    },
    swap: (a, b) => {
      if (isValidIndex(a) && isValidIndex(b) && a !== b) {
        rearrange((uids) => {
          // Both indexes were checked above.
          [uids[a], uids[b]] = [uids[b] as string, uids[a] as string];
        });
      }
    },
    replace: (values) => {
      if (!isFrozen()) {
        apply(values.map((value) => store.add({ value, isHydrated: false })));
      }
    },
    destroy: () => {
      node.isDestroyed = true;
      getUids().forEach(store.drop);
      env.graph.remove(node);
      actor.stop();
    },
  };
  return node;
};
