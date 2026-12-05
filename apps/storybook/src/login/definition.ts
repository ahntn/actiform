import { field, object } from 'actiform';
import { zodValidator } from 'actiform/zod';
import { z } from 'zod';

const MIN_PASSWORD = 8;

export const loginDefinition = object({
  email: field({ default: '', validate: zodValidator(z.email('Enter a valid email address.')) }),
  password: field({
    default: '',
    validate: zodValidator(z.string().min(MIN_PASSWORD, 'Use at least 8 characters.')),
  }),
});
