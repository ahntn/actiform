import type { Dep, DependencyDeclaration } from './dependency-refs';
import type { FieldConfig } from './types';

export type AggregateOptions<TValue> = {
  /** Returns an error for the composed value, or undefined when it is fine. */
  validate?(value: TValue): string | undefined;
  /** Runs after the sync validator passes. A newer commit aborts it. */
  validateAsync?(value: TValue, context: { signal: AbortSignal }): Promise<string | undefined>;
};

export type FieldDef<TValue> = {
  readonly kind: 'field';
  readonly config: FieldConfig<TValue>;
  readonly dependsOn?: DependencyDeclaration | undefined;
};

// Shape and ArrayDef are interfaces because the three definition types refer to each other.
export interface Shape {
  [key: string]: AnyDef;
}

export type ObjectDef<TShape extends Shape = Shape> = {
  readonly kind: 'object';
  readonly shape: TShape;
  readonly options: AggregateOptions<unknown>;
};

export interface ArrayDef<TItem = unknown> {
  readonly kind: 'array';
  readonly item: TItem;
  readonly defaultRows: readonly unknown[];
  readonly options: AggregateOptions<unknown>;
}

export type AnyDef = FieldDef<unknown> | ObjectDef | ArrayDef;

/** The composed value a definition produces. */
export type ValueOf<TDef> =
  TDef extends FieldDef<infer TValue>
    ? TValue
    : TDef extends { readonly kind: 'object'; readonly shape: infer TShape }
      ? { [K in keyof TShape]: ValueOf<TShape[K]> }
      : TDef extends { readonly kind: 'array'; readonly item: infer TItem }
        ? ValueOf<TItem>[]
        : never;

/** What set, hydrate and array defaults accept: any part of the value. */
export type InputOf<TDef> =
  TDef extends FieldDef<infer TValue>
    ? TValue
    : TDef extends { readonly kind: 'object'; readonly shape: infer TShape }
      ? { [K in keyof TShape]?: InputOf<TShape[K]> }
      : TDef extends { readonly kind: 'array'; readonly item: infer TItem }
        ? readonly InputOf<TItem>[]
        : never;

/** The reaction's first argument: one entry per declared dependency. */
export type DependencyValues<TDeps extends readonly (Dep<unknown> | string)[]> = {
  [K in keyof TDeps]: TDeps[K] extends Dep<infer TValue> ? TValue : unknown;
};
