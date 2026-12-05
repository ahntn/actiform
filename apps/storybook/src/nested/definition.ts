import { field, object } from 'actiform';
import { zodValidator } from 'actiform/zod';
import { z } from 'zod';

const required = (message: string) => zodValidator(z.string().min(1, message));

export const profileDefinition = object({
  displayName: field({ default: '', validate: required('Enter a display name.') }),
  contact: object({
    address: object({
      street: field({ default: '', validate: required('Enter a street.') }),
      town: field({ default: '', validate: required('Enter a town.') }),
    }),
  }),
  security: object({
    password: field({
      default: '',
      validate: zodValidator(z.string().min(8, 'Use at least 8 characters.')),
    }),
    confirm: field({
      default: '',
      // A dependency lets one field check itself against another.
      dependsOn: ({ path }) => [path<string>('password')],
      validate: (value, context) =>
        value === context.dependencies[0] ? undefined : 'The passwords do not match.',
    }),
  }),
});
