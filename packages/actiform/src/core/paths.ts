import { isIndex } from './dependency-refs';
import type { InternalAggregate, InternalNode } from './node';
import type { AnyNode, NodeOf } from './node-types';

// Matched by their marker properties, which is cheaper than comparing whole node types.
type Step<TNode, TKey extends string> = TNode extends {
  readonly definition: { readonly shape: infer TShape };
}
  ? TKey extends keyof TShape
    ? NodeOf<TShape[TKey]>
    : never
  : TNode extends { readonly kind: 'array'; readonly item: infer TItem }
    ? TKey extends `${number}`
      ? NodeOf<TItem>
      : never
    : never;

/** The node a dotted path leads to. Follows the one path given, never listing all of them. */
export type PathNode<TNode, TPath extends string> = string extends TPath
  ? AnyNode
  : TPath extends `${infer THead}.${infer TRest}`
    ? PathNode<Step<TNode, THead>, TRest>
    : Step<TNode, TPath>;

/** Get-or-create by dotted path. Undefined for a missing row or an unknown path. */
export const getField = <TNode extends { readonly kind: 'object' | 'array' }, TPath extends string>(
  from: TNode,
  path: TPath,
): PathNode<TNode, TPath> | undefined => {
  // Public nodes are views of the internal ones.
  let node: InternalNode | undefined = from as unknown as InternalNode;
  for (const segment of path.split('.')) {
    const isAggregate: boolean = node !== undefined && node.kind !== 'field';
    const isBadRow: boolean = node?.kind === 'array' && !isIndex(segment);
    node = isAggregate && !isBadRow ? (node as InternalAggregate).lookup(segment) : undefined;
  }
  return node as PathNode<TNode, TPath> | undefined;
};
