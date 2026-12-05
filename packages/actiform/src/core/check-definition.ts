import type { AnyDef } from './definition-types';
import { isIndex, toRefs, type DependencyRef } from './dependency-refs';

// One entry per position in the tree, with all rows of an array sharing one.
type TemplateNode = {
  def: AnyDef;
  name: string;
  parent?: TemplateNode;
  children: Map<string, TemplateNode>;
  targets: TemplateNode[];
};

const ROW = '*';

const build = (def: AnyDef, name: string, parent?: TemplateNode): TemplateNode => {
  const node: TemplateNode = {
    def,
    name,
    ...(parent && { parent }),
    children: new Map(),
    targets: [],
  };
  const entries: [string, AnyDef][] =
    def.kind === 'object'
      ? Object.entries(def.shape)
      : def.kind === 'array'
        ? [[ROW, def.item as AnyDef]]
        : [];
  for (const [key, child] of entries) {
    node.children.set(key, build(child, name === '' ? key : `${name}.${key}`, node));
  }
  return node;
};

const findRow = (node: TemplateNode): TemplateNode | undefined =>
  node.parent?.def.kind === 'array' ? node : node.parent && findRow(node.parent);

const resolveTemplate = (root: TemplateNode, from: TemplateNode, ref: DependencyRef) => {
  const start = { root, sibling: from.parent, row: findRow(from) }[ref.from];
  let target = start;
  let hasIndex = false;
  for (const segment of ref.segments) {
    const isRow = target?.def.kind === 'array' && isIndex(segment);
    hasIndex ||= isRow;
    target = target?.children.get(isRow ? ROW : segment);
  }
  if (!target) {
    throw new Error(`Field "${from.name}" depends on an unknown path "${ref.segments.join('.')}".`);
  }
  return { target, hasIndex };
};

const ancestorsAndSelf = (node: TemplateNode): Set<TemplateNode> => {
  const found = new Set<TemplateNode>();
  for (let next: TemplateNode | undefined = node; next; next = next.parent) {
    found.add(next);
  }
  return found;
};

const reaches = (
  from: TemplateNode,
  forbidden: Set<TemplateNode>,
  seen: Set<TemplateNode>,
): boolean => {
  if (forbidden.has(from)) {
    return true;
  }
  if (seen.has(from)) {
    return false;
  }
  seen.add(from);
  const next = [...from.targets, ...from.children.values()];
  return next.some((node) => reaches(node, forbidden, seen));
};

const collect = (node: TemplateNode): TemplateNode[] => [
  node,
  ...[...node.children.values()].flatMap(collect),
];

/**
 * Throws for unknown paths and for loops that are certain from the definition alone.
 * Paths with a row index are left out of the loop check: row 2 may depend on row 1,
 * so only the real links can tell, when the fields are created.
 */
export const checkDefinition = (definition: AnyDef): void => {
  const root = build(definition, '');
  const fields: TemplateNode[] = [];
  for (const node of collect(root)) {
    if (node.def.kind !== 'field') {
      continue;
    }
    fields.push(node);
    for (const ref of toRefs(node.def.dependsOn)) {
      const { target, hasIndex } = resolveTemplate(root, node, ref);
      if (!hasIndex) {
        node.targets.push(target);
      }
    }
  }
  for (const node of fields) {
    const forbidden = ancestorsAndSelf(node);
    if (node.targets.some((target) => reaches(target, forbidden, new Set()))) {
      throw new Error(`Field "${node.name}" is part of a dependency loop.`);
    }
  }
};
