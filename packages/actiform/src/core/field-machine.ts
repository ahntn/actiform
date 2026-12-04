import { setup } from 'xstate';

import { applyUpdater, getRuntime } from './field-config';
import { commitResult } from './field-errors';
import { runSyncValidator } from './field-validation';
import { nextValue, pristine } from './field-values';
import type { FieldContext, FieldEvent, FieldSettings } from './types';

type FieldInput = { defaultValue: unknown; settings: FieldSettings };

const base = setup({
  types: {
    context: {} as FieldContext,
    events: {} as FieldEvent,
    input: {} as FieldInput,
  },
  guards: {
    validatesOnChange: (scope) => scope.context.settings.modes.change,
    validatesOnMount: (scope) => scope.context.settings.modes.mount,
    // A value that already has a result is not checked again just because focus left.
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
    if (event.type !== 'change' && event.type !== 'set') {
      return;
    }
    const changes = nextValue(getRuntime(self), context, event.value);
    if (changes) {
      enqueue.assign(changes);
      enqueue.raise({ type: raised });
    }
  });

export const fieldMachine = base.createMachine({
  id: 'field',
  context: (scope) => pristine(scope.input.defaultValue, scope.input.settings),
  type: 'parallel',
  states: {
    touch: {
      initial: 'untouched',
      states: {
        untouched: { on: { blur: { target: 'touched' } } },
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
            return event.type === 'hydrate'
              ? pristine(applyUpdater(getRuntime(self), event.value), context.settings)
              : {};
          }),
        },
      },
      states: {
        settled: {
          on: {
            blur: { guard: 'needsCheckOnBlur', target: 'checking' },
            mount: { guard: 'validatesOnMount', target: 'checking' },
          },
        },
        waiting: {
          after: { debounce: { target: 'checking' } },
          // Blur flushes the debounce whatever the blur mode says.
          on: { blur: { target: 'checking' } },
        },
        checking: {
          entry: base.assign({
            errors: (scope) => ({
              sync: runSyncValidator(getRuntime(scope.self), scope.context),
            }),
          }),
          always: {
            target: 'settled',
            actions: base.assign((scope) => commitResult(scope.context)),
          },
        },
      },
    },
  },
});
