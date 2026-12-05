import { field, object } from 'actiform';
import { zodValidator } from 'actiform/zod';
import { z } from 'zod';

export const login = object({
  email: field({ default: '', validate: zodValidator(z.email('Enter a valid email address.')) }),
});
