import { field, object } from 'actiform';

import { wait } from '../shared/fake-server';

/** Invented names that count as taken. */
export const TAKEN = ['marlin', 'pebble'];
const MIN_LENGTH = 3;
const DEBOUNCE_MS = 300;
const LOOKUP_MS = 600;

export const signUpDefinition = object({
  username: field({
    default: '',
    validateOn: { change: true, blur: true },
    debounceMs: DEBOUNCE_MS,
    updater: (incoming) => String(incoming).toLowerCase(),
    validate: (value) => (value.length < MIN_LENGTH ? 'Use at least 3 characters.' : undefined),
    // The signal is aborted as soon as the value changes, so a stale answer never lands.
    validateAsync: async (value, context) => {
      await wait(LOOKUP_MS, context.signal);
      return TAKEN.includes(value) ? 'That name is taken.' : undefined;
    },
  }),
});
