import type { AnyDef } from './definition-types';
import type { DependencyGraph } from './dependency-graph';
import { getDelta, NO_FLAGS, type Counts, type Flags } from './flags';
import type { PendingWork } from './pending-work';

/** A starting value handed down by a parent, replacing the definition's default. */
export type Seed = {
  value: unknown;
  /** Hydrated values pass through the updater. Default values do not. */
  isHydrated: boolean;
};

/** What every node of one form shares. */
export type FormEnv = {
  graph: DependencyGraph;
  work: PendingWork;
  /** True while the form is validating or submitting. One shared flag, so locking is O(1). */
  isLocked: () => boolean;
  /** Called after a user or code change, as opposed to a reaction or a restore. */
  edited: () => void;
  /** True inside reset and hydrate, which restore data and so trigger nothing. */
  isRestoring: () => boolean;
  restore: (work: () => void) => void;
  createNode: (def: AnyDef, position: Position, seed?: Seed) => InternalNode;
};

export type Position = { parent?: InternalAggregate; key: string };

/** The untyped view of a node that the form works with. */
export type InternalNode = {
  readonly kind: AnyDef['kind'];
  readonly position: Position;
  isDestroyed: boolean;
  getValue: () => unknown;
  getFlags: () => Flags;
  subscribe: (listener: () => void) => () => void;
  /** Method syntax: a field takes field events, an object or array takes commands. */
  send(event: { type: string; value?: unknown }): void;
  /** Removes external errors from this node and every created node below it. */
  clearExternalErrors: () => void;
  /** Aborts running checks on this node and every created node below it. */
  cancelChecks: () => void;
  /** Wires and starts what needs the node to be reachable from its parent first. */
  attach: () => void;
  destroy: () => void;
};

export type InternalAggregate = InternalNode & {
  readonly kind: 'object' | 'array';
  /** Get-or-create by key or row index. Undefined when there is no such child. */
  lookup: (segment: string) => InternalNode | undefined;
  /** The created children with their path segments, in definition or row order. */
  createdChildren: () => [string, InternalNode][];
  /** A value somewhere below changed. */
  childCommitted: () => void;
  /** A node somewhere below was reset or hydrated. */
  restoredBelow: () => void;
};

export const toListener = (
  actor: {
    subscribe(observer: { next(): void; complete(): void }): { unsubscribe(): void };
  },
  listener: () => void,
): (() => void) => {
  // Stopping an actor completes its observers, so a destroyed node is heard of too.
  const subscription = actor.subscribe({
    next: () => {
      listener();
    },
    complete: () => {
      listener();
    },
  });
  return () => {
    subscription.unsubscribe();
  };
};

/** Tells dependents and every ancestor that this node's value changed. */
export const announceCommit = (env: FormEnv, node: InternalNode): void => {
  if (env.isRestoring()) {
    return;
  }
  env.graph.targetChanged(node);
  node.position.parent?.childCommitted();
};

/**
 * A child of a destroyed node is born destroyed: never wired or counted. Why: a late
 * render can still ask a removed row for a field, and that must not create a live one.
 */
export const isOrphan = (parent: InternalNode, child: InternalNode): boolean => {
  if (parent.isDestroyed) {
    child.destroy();
  }
  return parent.isDestroyed;
};

/**
 * Tells every ancestor's subscribers about a reset or hydrate. Why: a restore commits
 * nothing, so a composed value shown above would otherwise go stale. Only the outermost
 * restore announces itself.
 */
export const announceRestore = (env: FormEnv, node: InternalNode): void => {
  if (env.isRestoring()) {
    return;
  }
  for (let above = node.position.parent; above; above = above.position.parent) {
    above.restoredBelow();
  }
};

/** A node that cannot be wired is thrown away, so the next access fails the same way. */
export const attachOrDiscard = (node: InternalNode, forget: () => void): void => {
  try {
    node.attach();
  } catch (error) {
    forget();
    node.destroy();
    throw error;
  }
};

/** Keeps a parent's counts in step with one child. Returns the function that undoes it. */
export const trackFlags = (
  env: FormEnv,
  child: InternalNode,
  report: (delta: Counts) => void,
): (() => void) => {
  let reported: Flags = NO_FLAGS;
  let isTracking = true;
  const sync = (next: Flags) => {
    const delta = getDelta(reported, next);
    reported = next;
    if (delta) {
      report(delta);
    }
  };
  const update = () => {
    if (isTracking && !child.isDestroyed) {
      sync(child.getFlags());
    }
  };
  const unsubscribe = child.subscribe(update);
  // Deferred, so that creating a child during a React render does not update its parent.
  env.work.defer(update);
  return () => {
    isTracking = false;
    unsubscribe();
    sync(NO_FLAGS);
  };
};
