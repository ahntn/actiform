import { setup } from 'xstate';

import { applyUpdater, getRuntime } from './field-config';
import { commitResult } from './field-errors';
import { runSyncValidator } from './field-validation';
import { nextValue, pristine } from './field-values';
import type { FieldContext, FieldEvent } from './types';

type FieldInput = { defaultValue: unknown };

const base = setup({
  types: {
    context: {} as FieldContext,
    events: {} as FieldEvent,
    input: {} as FieldInput,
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
  context: (scope) => pristine(scope.input.defaultValue),
  type: 'parallel',
  states: {
    validity: {
      initial: 'settled',
      on: {
        change: { actions: applyValue('internal.edited') },
        set: { actions: applyValue('internal.check') },
        'internal.edited': { target: '.settled' },
        'internal.check': { target: '.checking' },
        validate: { target: '.checking' },
        reset: {
          target: '.settled',
          actions: base.assign((scope) => pristine(scope.context.defaultValue)),
        },
        hydrate: {
          target: '.settled',
          actions: base.assign((scope) => {
            const { event, self } = scope;
            // The guard only narrows the type: this runs for hydrate alone.
            return event.type === 'hydrate'
              ? pristine(applyUpdater(getRuntime(self), event.value))
              : {};
          }),
        },
      },
      states: {
        settled: {},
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
