import type { SnapshotFrom } from 'xstate';

import type { aggregateMachine } from './aggregate-machine';
import type { FieldActor } from './create-field';
import type { AnyDef, FieldDef, InputOf, ObjectDef, Shape, ValueOf } from './definition-types';
import type { Flags } from './flags';
import type { SubmissionState } from './form-machine';
import type { SubmitHandler, SubmitResult } from './form-submit';
import type { FieldEvent } from './types';

export type AggregateCommand<TInput = unknown> =
  | { type: 'set'; value: TInput }
  | { type: 'hydrate'; value: TInput }
  | { type: 'reset' }
  | { type: 'validate' }
  | { type: 'setError'; error: string }
  | { type: 'clearError' };

export type FieldSnapshot = ReturnType<FieldActor['getSnapshot']>;
export type AggregateSnapshot = SnapshotFrom<typeof aggregateMachine>;

// Method syntax on purpose, so that a node of a narrow type fits where any node is expected.
type BaseNode<TValue, TSnapshot> = {
  /** Composed from current values when read. */
  getValue(): TValue;
  getSnapshot(): TSnapshot;
  getFlags(): Flags;
  /** True once the node's row was removed or replaced, or the form destroyed. */
  readonly isDestroyed: boolean;
  /** Calls the listener after each transition and on destroy. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

export type FieldNode<TValue = unknown> = BaseNode<TValue, FieldSnapshot> & {
  readonly kind: 'field';
  send(event: FieldEvent): void;
};

export type ObjectNode<TShape extends Shape = Shape> = BaseNode<
  ValueOf<ObjectDef<TShape>>,
  AggregateSnapshot
> & {
  readonly kind: 'object';
  readonly definition: ObjectDef<TShape>;
  send(command: AggregateCommand<InputOf<ObjectDef<TShape>>>): void;
  /** Get-or-create. Safe to call repeatedly. */
  child<K extends keyof TShape & string>(key: K): NodeOf<TShape[K]>;
};

export type Row<TItem> = { readonly uid: string; readonly node: NodeOf<TItem> };

export type ArrayNode<TItem = AnyDef> = BaseNode<ValueOf<TItem>[], AggregateSnapshot> & {
  readonly kind: 'array';
  readonly item: TItem;
  send(command: AggregateCommand<readonly InputOf<TItem>[]>): void;
  rows(): readonly Row<TItem>[];
  /** The row at an index, or undefined. */
  child(index: number): NodeOf<TItem> | undefined;
  // The operations below do nothing, and return undefined, while the form is locked.
  append(value?: InputOf<TItem>): Row<TItem> | undefined;
  prepend(value?: InputOf<TItem>): Row<TItem> | undefined;
  insert(index: number, value?: InputOf<TItem>): Row<TItem> | undefined;
  remove(uid: string): void;
  move(from: number, to: number): void;
  swap(a: number, b: number): void;
  replace(values: readonly InputOf<TItem>[]): void;
};

export type NodeOf<TDef> =
  TDef extends FieldDef<infer TValue>
    ? FieldNode<TValue>
    : TDef extends { readonly kind: 'object'; readonly shape: infer TShape extends Shape }
      ? ObjectNode<TShape>
      : TDef extends { readonly kind: 'array'; readonly item: infer TItem }
        ? ArrayNode<TItem>
        : never;

export type AnyNode = FieldNode | ObjectNode | ArrayNode<unknown>;

/** Root counters in one object, which stays the same until a value in it changes. */
export type FormSummary = { isValid: boolean; isDirty: boolean; isChecking: boolean };

export type FormNode<TShape extends Shape = Shape> = ObjectNode<TShape> & {
  /**
   * Validates everything, then calls the handler with the current values. Never rejects.
   * While a submit is running, returns that submit's promise.
   */
  submit(handler: SubmitHandler<ValueOf<ObjectDef<TShape>>>): Promise<SubmitResult>;
  /** Aborts the running submit and its checks, and returns to idle. */
  cancel(): void;
  readonly submission: {
    getSnapshot(): SubmissionState;
    subscribe(listener: () => void): () => void;
  };
  getSummary(): FormSummary;
  /** Stops every actor. The form cannot be used afterwards. */
  destroy(): void;
};
