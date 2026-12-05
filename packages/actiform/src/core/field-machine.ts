import { assign, setup } from 'xstate';

import { getRuntime, isLocked } from './field-config';
import { commitResult, keptForCheck, toErrorMessage, withExternal } from './field-errors';
import { asyncValidator, runReaction, runSyncValidator } from './field-validation';
import { hydrated, nextValue, pristine } from './field-values';
import { KEEP, type FieldContext, type FieldEvent, type FieldSettings } from './types';

type FieldInput = { defaultValue: unknown; settings: FieldSettings };

const base = setup({
  types: {
    context: {} as FieldContext,
    events: {} as FieldEvent,
    input: {} as FieldInput,
  },
  actors: { asyncValidator },
  guards: {
    needsAsync: (scope) => {
      const { settings, errors } = scope.context;
      return settings.hasAsync && errors.sync === undefined && errors.updater === undefined;
    },
    validatesOnChange: (scope) => scope.context.settings.modes.change,
    validatesOnMount: (scope) => scope.context.settings.modes.mount,
    // A value that already has a result is not checked again just because focus left.
    // Not while an edit awaits its first check: the user may still be typing it.
    canRevalidate: (scope) => scope.context.hasValidated && scope.context.isValidated,
    needsCheckOnBlur: (scope) => !scope.context.isValidated && scope.context.settings.modes.blur,
  },
  delays: {
    debounce: (scope) => scope.context.settings.debounceMs,
  },
});

// Compares and stores the value once, then raises an event so the state change
// needs no guard that would call the user's updater a second time.
const applyValue = (raised: 'internal.edited' | 'internal.check') =>
  base.enqueueActions((scope) => {
    const { context, event, self, enqueue } = scope;
    const runtime = getRuntime(self);
    if ((event.type !== 'change' && event.type !== 'set') || isLocked(runtime)) {
      return;
    }
    const update = nextValue(runtime, context, event.value);
    if (update) {
      enqueue.assign(update.changes);
      enqueue.raise({ type: update.isEquivalent ? 'internal.equivalent' : raised });
    }
  });

const applyBlur = base.enqueueActions((scope) => {
  const { self, enqueue } = scope;
  if (!isLocked(getRuntime(self))) {
    enqueue.raise({ type: 'internal.blur' });
  }
});

// Not blocked by the lock: reactions are internal and must run while a form submits.
const applyDependency = base.enqueueActions((scope) => {
  const { context, event, self, enqueue } = scope;
  const runtime = getRuntime(self);
  const reaction =
    event.type === 'dependency.changed' ? runReaction(runtime, context.current) : { result: KEEP };
  const errors = { ...context.errors, reaction: reaction.error };
  enqueue.assign({ errors });
  if (reaction.error !== undefined) {
    return;
  }
  const update =
    reaction.result === KEEP
      ? undefined
      : nextValue(runtime, { ...context, errors }, reaction.result);
  if (update) {
    enqueue.assign(update.changes);
  }
  if (update && !update.isEquivalent) {
    // The reaction wins over a pending edit.
    enqueue.raise({ type: 'internal.check' });
    return;
  }
  enqueue.raise({ type: 'internal.revalidate' });
});

export const fieldMachine = base.createMachine({
  id: 'field',
  context: (scope) => pristine(scope.input.defaultValue, scope.input.settings),
  type: 'parallel',
  states: {
    touch: {
      initial: 'untouched',
      states: {
        untouched: { on: { 'internal.blur': { target: 'touched' } } },
        touched: { on: { reset: { target: 'untouched' }, hydrate: { target: 'untouched' } } },
      },
    },
    validity: {
      initial: 'settled',
      on: {
        change: { actions: applyValue('internal.edited') },
        set: { actions: applyValue('internal.check') },
        'internal.edited': [
          { guard: 'validatesOnChange', target: '.waiting' },
          { target: '.settled' },
        ],
        'internal.check': { target: '.checking' },
        validate: { target: '.checking' },
        blur: { actions: applyBlur },
        'dependency.changed': { actions: applyDependency },
        'dependency.removed': { actions: applyDependency },
        setError: {
          actions: base.assign({
            errors: (scope) =>
              scope.event.type === 'setError'
                ? withExternal(scope.context.errors, scope.event.error)
                : scope.context.errors,
          }),
        },
        clearError: {
          actions: base.assign({
            errors: (scope) => withExternal(scope.context.errors, undefined),
          }),
        },
        reset: {
          target: '.settled',
          actions: base.assign((scope) =>
            pristine(scope.context.defaultValue, scope.context.settings),
          ),
        },
        hydrate: {
          target: '.settled',
          actions: base.assign((scope) => {
            const { context, event, self } = scope;
            // The guard only narrows the type: this runs for hydrate alone.
            return event.type === 'hydrate' ? hydrated(getRuntime(self), context, event.value) : {};
          }),
        },
      },
      states: {
        settled: {
          on: {
            'internal.blur': { guard: 'needsCheckOnBlur', target: 'checking' },
            // Pristine fields stay quiet until they have been validated once.
            'internal.revalidate': { guard: 'canRevalidate', target: 'checking' },
            mount: { guard: 'validatesOnMount', target: 'checking' },
          },
        },
        waiting: {
          after: { debounce: { target: 'checking' } },
          // Blur flushes the debounce whatever the blur mode says.
          // No revalidate here: the value is still changing, and the debounce will check it.
          on: {
            'internal.blur': { target: 'checking' },
            // Still typing, so the pause starts over even though the value is equivalent.
            'internal.equivalent': { target: 'waiting', reenter: true },
          },
        },
        checking: {
          initial: 'sync',
          // Already checking this value. A new value arrives as internal.check instead.
          on: {
            validate: {},
            // Marked unchecked: a revalidation has already dropped the old errors.
            cancel: {
              target: 'settled',
              actions: base.assign({ isValidated: false, isPending: true }),
            },
            // A running check used the old dependency values, so start it again.
            'internal.revalidate': { target: 'checking', reenter: true },
          },
          states: {
            sync: {
              entry: base.assign({
                errors: (scope) => {
                  const kept = keptForCheck(scope.context.errors);
                  // A value the updater rejected is raw input, which validators do not expect.
                  return kept.updater === undefined
                    ? { ...kept, sync: runSyncValidator(getRuntime(scope.self), scope.context) }
                    : kept;
                },
              }),
              always: [{ guard: 'needsAsync', target: 'async' }, { target: 'done' }],
            },
            async: {
              invoke: {
                src: 'asyncValidator',
                input: (scope) => ({
                  field: scope.self,
                  value: scope.context.inFlight,
                  defaultValue: scope.context.defaultValue,
                }),
                onDone: {
                  target: 'done',
                  // Plain assign, unlike base.assign, accepts the done and error events here.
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
          onDone: {
            target: 'settled',
            actions: assign((scope) => commitResult(scope.context)),
          },
        },
      },
    },
  },
});
