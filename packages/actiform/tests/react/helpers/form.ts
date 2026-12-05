import { array, createForm, field, object } from '../../../src/core/index';

export const required = (value: string) => (value === '' ? 'Required' : undefined);

export const makeForm = (rows: readonly { name?: string }[] = [{ name: 'a' }, { name: 'b' }]) =>
  createForm(
    object({
      title: field({ default: '', validate: required }),
      other: field({ default: '' }),
      items: array({
        item: object({ name: field({ default: '' }) }),
        default: rows,
      }),
    }),
  );
