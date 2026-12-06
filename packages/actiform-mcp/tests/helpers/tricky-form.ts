import { createForm, field, KEEP, object } from 'actiform';

import type { FormSpec } from '../../src/spec';

/** What the sample form lacks: a reaction, an async check, and a rule across two fields. */
export const makeTrickySpec = (options: { slowMs?: number; timeoutMs?: number } = {}): FormSpec => {
  const form = createForm(
    object(
      {
        country: field({ default: 'US' }),
        // Changes when the country does, so the agent must be told.
        currency: field({
          default: 'USD',
          dependsOn: ['country'],
          react: ([country]) => (country === 'DE' ? 'EUR' : KEEP),
        }),
        username: field({
          default: '',
          validateAsync: async (value: string) => {
            await new Promise((resolve) => setTimeout(resolve, options.slowMs ?? 0));
            return value === 'taken' ? 'That username is taken' : undefined;
          },
        }),
        start: field({ default: 1 }),
        end: field({ default: 5 }),
      },
      // Conflicting fields: each is fine alone, the pair is not.
      { validate: (v) => (v.end < v.start ? 'end must not be before start' : undefined) },
    ),
  );
  return {
    form,
    title: 'Booking',
    onSubmit: () => undefined,
    fields: {
      country: { type: 'string', label: 'Country', options: ['US', 'DE'] },
      currency: { type: 'string', label: 'Currency' },
      username: { type: 'string', label: 'Username' },
      start: { type: 'number', label: 'Start day' },
      end: { type: 'number', label: 'End day' },
    },
    ...(options.timeoutMs !== undefined && { settleTimeoutMs: options.timeoutMs }),
  };
};
