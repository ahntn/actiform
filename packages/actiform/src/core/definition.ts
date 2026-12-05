import type {
  AggregateOptions,
  AnyDef,
  ArrayDef,
  DependencyValues,
  FieldDef,
  InputOf,
  ObjectDef,
  Shape,
  ValueOf,
} from './definition-types';
import type { DependencyDeclaration, DependencyEntry } from './dependency-refs';
import type { FieldConfig, KEEP } from './types';

export type FieldSpec<TValue, TDeps extends readonly DependencyEntry[]> = Omit<
  FieldConfig<TValue>,
  'react'
> & {
  /** Fields, objects or arrays this field listens to. */
  dependsOn?: DependencyDeclaration<TDeps>;
  /** Runs when a dependency changes. The result is handled like a value set by code. */
  react?(dependencies: DependencyValues<TDeps>, current: TValue): NoInfer<TValue> | typeof KEEP;
};

export const field = <TValue, const TDeps extends readonly DependencyEntry[] = []>(
  spec: FieldSpec<TValue, TDeps>,
): FieldDef<TValue> => {
  const { dependsOn, ...config } = spec;
  // The tuple type of the reaction is erased here; the form passes one value per entry.
  return { kind: 'field', config, dependsOn };
};

export const object = <TShape extends Shape>(
  shape: TShape,
  options: AggregateOptions<ValueOf<ObjectDef<TShape>>> = {},
): ObjectDef<TShape> => {
  const dotted = Object.keys(shape).find((key) => key.includes('.'));
  if (dotted !== undefined) {
    throw new Error(`Keys cannot contain a dot, because paths are dotted: "${dotted}".`);
  }
  return { kind: 'object', shape, options };
};

export const array = <TItem extends AnyDef>(
  spec: { item: TItem; default?: readonly InputOf<TItem>[] } & AggregateOptions<ValueOf<TItem>[]>,
): ArrayDef<TItem> => {
  const { item, default: defaultRows = [], ...options } = spec;
  return { kind: 'array', item, defaultRows, options };
};
