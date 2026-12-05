import { assign, fromPromise, setup } from 'xstate';

import type { AggregateOptions } from './definition-types';
import { toErrorMessage } from './field-errors';
import { addCounts, NO_COUNTS, type Counts } from './flags';

export type AggregateErrors = {
  sync?: string | undefined;
  async?: string | undefined;
  /** From outside, such as a server response. A change to the value below clears it. */
  external?: string | undefined;
};

/** Snapshot data for an object or array. Child values and actors are not kept here. */
export type AggregateContext = {
  hasValidator: boolean;
  hasAsync: boolean;
  counts: Counts;
  errors: AggregateErrors;
  /** Row ids in order. Empty for objects. */
  uids: readonly string[];
  /** Counts resets and hydrates made directly on something below. */
  restoredBelow: number;
  /** The rows that dirty and reset compare against. */
  baselineUids: readonly string[];
};

export type AggregateEvent =
  | { type: 'children'; delta: Counts }
  | { type: 'rows'; uids: readonly string[]; isBaseline: boolean }
  | { type: 'committed' }
  | { type: 'setError'; error: string }
  | { type: 'clearError' }
  | { type: 'validate' }
  | { type: 'cancel' }
  | { type: 'run' }
  | { type: 'restore' }
  | { type: 'restoredBelow' };

type AggregateRuntime = { options: AggregateOptions<unknown>; getValue: () => unknown };

// Same reason as for fields: functions stay out of snapshots.
const runtimes = new WeakMap<object, AggregateRuntime>();

export const registerAggregate = (actor: object, runtime: AggregateRuntime): void => {
  runtimes.set(actor, runtime);
};

const getRuntime = (actor: object): AggregateRuntime => {
  const runtime = runtimes.get(actor);
  if (!runtime) {
    throw new Error('Object and array actors must be created with createForm().');
  }
  return runtime;
};

const runSync = (actor: object): string | undefined => {
  const { options, getValue } = getRuntime(actor);
  try {
    return options.validate?.(getValue());
  } catch (error) {
    return toErrorMessage(error);
  }
};

const asyncValidator = fromPromise<string | undefined, { owner: object }>(async (scope) => {
  const { options, getValue } = getRuntime(scope.input.owner);
  return options.validateAsync?.(getValue(), { signal: scope.signal });
});

type AggregateInput = Pick<AggregateContext, 'hasValidator' | 'hasAsync' | 'uids'>;

const base = setup({
  types: {
    context: {} as AggregateContext,
    events: {} as AggregateEvent,
    input: {} as AggregateInput,
  },
  actors: { asyncValidator },
  actions: {
    clearExternal: assign({
      errors: (scope) => ({ ...scope.context.errors, external: undefined }),
    }),
  },
  guards: {
    hasValidator: (scope) => scope.context.hasValidator,
    childrenSettled: (scope) => scope.context.counts.checking === 0,
    needsAsync: (scope) => scope.context.hasAsync && scope.context.errors.sync === undefined,
  },
});

export const aggregateMachine = base.createMachine({
  id: 'aggregate',
  context: (scope) => ({
    ...scope.input,
    baselineUids: scope.input.uids,
    restoredBelow: 0,
    counts: { ...NO_COUNTS },
    errors: {},
  }),
  initial: 'settled',
  on: {
    // The guards below only narrow the event type: each runs for one event alone.
    children: {
      actions: base.assign((scope) => {
        const { context, event } = scope;
        return event.type === 'children' ? { counts: addCounts(context.counts, event.delta) } : {};
      }),
    },
    rows: {
      actions: base.assign((scope) => {
        const { context, event } = scope;
        if (event.type !== 'rows') {
          return {};
        }
        const { uids, isBaseline } = event;
        return { uids, baselineUids: isBaseline ? uids : context.baselineUids };
      }),
    },
    // Leaving checking stops the invoked validator, so the latest commit wins.
    committed: [
      { guard: 'hasValidator', target: '.waiting', actions: 'clearExternal' },
      { actions: 'clearExternal' },
    ],
    setError: {
      actions: base.assign({
        errors: (scope) =>
          scope.event.type === 'setError'
            ? { ...scope.context.errors, external: scope.event.error }
            : scope.context.errors,
      }),
    },
    clearError: { actions: 'clearExternal' },
    validate: { guard: 'hasValidator', target: '.waiting' },
    cancel: { target: '.settled' },
    // For subscribers only: the composed value changed, but nothing is checked.
    restoredBelow: {
      actions: base.assign({ restoredBelow: (scope) => scope.context.restoredBelow + 1 }),
    },
    restore: { target: '.settled', actions: base.assign({ errors: {} }) },
  },
  states: {
    settled: {},
    // The node sends run in a microtask, which collapses commits made in one tick.
    waiting: { on: { run: { target: 'queued' } } },
    queued: { always: { guard: 'childrenSettled', target: 'checking' } },
    checking: {
      initial: 'sync',
      // validate does not restart a check that is already running.
      on: { validate: {} },
      states: {
        sync: {
          entry: base.assign({
            errors: (scope) => ({
              external: scope.context.errors.external,
              sync: runSync(scope.self),
            }),
          }),
          always: [{ guard: 'needsAsync', target: 'async' }, { target: 'done' }],
        },
        async: {
          invoke: {
            src: 'asyncValidator',
            input: (scope) => ({ owner: scope.self }),
            onDone: {
              target: 'done',
              actions: assign({
                errors: (scope) => ({ ...scope.context.errors, async: scope.event.output }),
              }),
            },
            onError: {
              target: 'done',
              actions: assign({
                errors: (scope) => ({
                  ...scope.context.errors,
                  async: toErrorMessage(scope.event.error),
                }),
              }),
            },
          },
        },
        done: { type: 'final' },
      },
      onDone: { target: 'settled' },
    },
  },
});
