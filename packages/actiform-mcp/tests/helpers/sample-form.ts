import { array, createForm, field, object, type SubmitHandler } from 'actiform';
import { z } from 'zod';

import type { FormSpec } from '../../src/spec';

const name = z.string().min(2).max(40);
const email = z.email();

const check = (schema: z.ZodType) => (value: unknown) => {
  const result = schema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
};

/** A small sign-up form with a nested object, a secret and a field nobody declared. */
export const makeSpec = (onSubmit: SubmitHandler = () => undefined): FormSpec => {
  const form = createForm(
    object({
      name: field({ default: '', validate: check(name) }),
      email: field({ default: '', validate: check(email) }),
      plan: field({ default: 'free' }),
      // The message quotes the value, as a careless author's might.
      token: field({
        default: '',
        validate: (value: string) => (value.length < 8 ? `"${value}" is too short` : undefined),
      }),
      address: object({ city: field({ default: '' }) }),
      hidden: field({ default: 'internal' }),
      tags: array({ item: field({ default: '' }) }),
    }),
  );
  return {
    form,
    title: 'Sign up',
    onSubmit,
    description: 'Create an account.',
    fields: {
      name: { type: 'string', label: 'Name', required: true, schema: name },
      email: { type: 'string', label: 'Email', required: true, schema: email },
      plan: { type: 'string', label: 'Plan', options: ['free', 'pro'] },
      token: { type: 'string', label: 'API token', sensitive: true },
      'address.city': { type: 'string', label: 'City' },
    },
  };
};
