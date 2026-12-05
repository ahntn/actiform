import { isIndex, type DependencyRef } from './dependency-refs';
import type { InternalAggregate, InternalNode } from './node';
import type { Defer } from './pending-work';

type Link = {
  ref: DependencyRef;
  target?: InternalNode | undefined;
  /** Set when a row operation removed the target: the objects and arrays that were above it. */
  removedFrom?: Set<InternalNode> | undefined;
};

const isAggregate = (node: InternalNode): node is InternalAggregate => node.kind !== 'field';

const findRow = (node: InternalNode): InternalNode | undefined => {
  const { parent } = node.position;
  return parent?.kind === 'array' ? node : parent && findRow(parent);
};

const getAncestors = (node: InternalNode): Set<InternalNode> => {
  const found = new Set<InternalNode>();
  for (let next = node.position.parent; next; next = next.position.parent) {
    found.add(next);
  }
  return found;
};

const getRoot = (node: InternalNode): InternalNode =>
  node.position.parent ? getRoot(node.position.parent) : node;

/** Walks a reference from a field, creating nodes on the way. Undefined for a missing row. */
const resolve = (dependent: InternalNode, ref: DependencyRef): InternalNode | undefined => {
  const starts = {
    root: () => getRoot(dependent),
    sibling: () => dependent.position.parent,
    row: () => findRow(dependent),
  };
  let node: InternalNode | undefined = starts[ref.from]();
  for (const segment of ref.segments) {
    const isMissingRow = node?.kind === 'array' && !isIndex(segment);
    node = node && isAggregate(node) && !isMissingRow ? node.lookup(segment) : undefined;
  }
  return node;
};

/** The links between fields of one form, since only the form sees the whole graph. */
export const createDependencyGraph = (isRestoring: () => boolean, defer: Defer) => {
  const links = new Map<InternalNode, Link[]>();
  const dependents = new Map<InternalNode, Set<InternalNode>>();
  const unresolved = new Set<InternalNode>();
  const changed = new Set<InternalNode>();
  const removed = new Set<InternalNode>();
  let isScheduled = false;
  // A loop leaves nodes half wired, so once one is found no more fields are linked.
  let loopError: Error | undefined;

  const flush = () => {
    isScheduled = false;
    const notices = [
      ...[...removed].map((node) => ({ node, type: 'dependency.removed' })),
      ...[...changed].map((node) => ({ node, type: 'dependency.changed' })),
    ];
    removed.clear();
    changed.clear();
    for (const notice of notices) {
      if (!notice.node.isDestroyed) {
        notice.node.send({ type: notice.type });
      }
    }
  };

  const schedule = (queue: Set<InternalNode>, dependent: InternalNode) => {
    queue.add(dependent);
    if (!isScheduled) {
      isScheduled = true;
      defer(flush);
    }
  };

  // A loop exists if the target already leads back to the dependent or to a node around it.
  const assertNoLoop = (dependent: InternalNode, target: InternalNode) => {
    const forbidden = new Set<InternalNode>();
    for (let node: InternalNode | undefined = dependent; node; node = node.position.parent) {
      forbidden.add(node);
    }
    const seen = new Set<InternalNode>();
    const queue = [target];
    for (let node = queue.pop(); node; node = queue.pop()) {
      if (forbidden.has(node)) {
        loopError = new Error(`Dependency loop through "${dependent.position.key}".`);
        throw loopError;
      }
      if (!seen.has(node)) {
        seen.add(node);
        queue.push(...(links.get(node) ?? []).flatMap((link) => link.target ?? []));
        queue.push(...(isAggregate(node) ? node.createdChildren().map(([, child]) => child) : []));
      }
    }
  };

  const connect = (dependent: InternalNode, link: Link): boolean => {
    const target = resolve(dependent, link.ref);
    if (!target) {
      unresolved.add(dependent);
      return false;
    }
    assertNoLoop(dependent, target);
    link.target = target;
    const set = dependents.get(target) ?? new Set();
    dependents.set(target, set.add(dependent));
    return true;
  };

  return {
    link: (dependent: InternalNode, refs: DependencyRef[]) => {
      if (refs.length === 0) {
        return;
      }
      if (loopError) {
        throw loopError;
      }
      const own: Link[] = refs.map((ref) => ({ ref }));
      links.set(dependent, own);
      for (const link of own) {
        connect(dependent, link);
      }
    },
    /** The current value of each dependency, read when needed and never copied. */
    read: (dependent: InternalNode): unknown[] =>
      (links.get(dependent) ?? []).map((link) => link.target?.getValue()),
    targetChanged: (target: InternalNode) => {
      for (const dependent of dependents.get(target) ?? []) {
        schedule(changed, dependent);
      }
    },
    /** Rows were added or replaced, so a link that was waiting for one may now connect. */
    structureChanged: () => {
      for (const dependent of [...unresolved]) {
        unresolved.delete(dependent);
        for (const link of links.get(dependent) ?? []) {
          if (!link.target && !link.removedFrom && connect(dependent, link) && !isRestoring()) {
            schedule(changed, dependent);
          }
        }
      }
    },
    /** Reset or hydrate rebuilt this array, so links to rows removed from it may return. */
    arrayRestored: (array: InternalNode) => {
      for (const [dependent, own] of links) {
        for (const link of own) {
          if (link.removedFrom?.has(array)) {
            link.removedFrom = undefined;
            unresolved.add(dependent);
          }
        }
      }
    },
    /** Drops a change that is waiting to be delivered. */
    forget: (dependent: InternalNode) => {
      changed.delete(dependent);
    },
    remove: (node: InternalNode) => {
      for (const link of links.get(node) ?? []) {
        if (link.target) {
          dependents.get(link.target)?.delete(node);
        }
      }
      links.delete(node);
      unresolved.delete(node);
      for (const dependent of dependents.get(node) ?? []) {
        for (const link of links.get(dependent) ?? []) {
          if (link.target === node) {
            link.target = undefined;
            // Reset and hydrate replace rows rather than remove them: wait for the new one.
            if (isRestoring()) {
              unresolved.add(dependent);
            } else {
              link.removedFrom = getAncestors(node);
            }
          }
        }
        if (!isRestoring()) {
          schedule(removed, dependent);
        }
      }
      dependents.delete(node);
    },
  };
};

export type DependencyGraph = ReturnType<typeof createDependencyGraph>;
