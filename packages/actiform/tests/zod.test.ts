import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { z } from 'zod';

import { array, createForm, field, object } from '../src/core/index';
import { zodAsyncValidator, zodValidator } from '../src/zod/index';

describe('zod adapter', () => {
  it('returns the first issue message, or undefined', () => {
    const validate = zodValidator(z.string().min(2, 'Short').regex(/^a/, 'No a'));
    expect(validate('b')).toBe('Short');
    expect(validate('ab')).toBeUndefined();
  });

  it('works on fields, objects and arrays, sync and async', async () => {
    const form = createForm(
      object({
        email: field({
          default: '',
          validate: zodValidator(z.email('Bad email')),
        }),
        name: field({
          default: 'x',
          validateAsync: zodAsyncValidator(
            z.string().refine((value) => Promise.resolve(value !== 'x'), 'Taken'),
          ),
        }),
        tags: array({
          item: field({ default: '' }),
          validate: zodValidator(z.array(z.string()).min(1, 'Add a tag')),
        }),
        range: object(
          { from: field({ default: 2 }), to: field({ default: 1 }) },
          {
            validate: zodValidator(
              z
                .object({ from: z.number(), to: z.number() })
                .refine((range) => range.from <= range.to, 'Backwards'),
            ),
          },
        ),
      }),
    );

    await expect(form.submit(vi.fn())).resolves.toBe('invalid');
    expect(form.child('email').getSnapshot().context.errors.sync).toBe('Bad email');
    expect(form.child('name').getSnapshot().context.errors.async).toBe('Taken');
    expect(form.child('tags').getSnapshot().context.errors.sync).toBe('Add a tag');
    expect(form.child('range').getSnapshot().context.errors.sync).toBe('Backwards');
  });

  it('does not apply transforms, and keeps the value type of the field', () => {
    const spec = field({ default: ' a ', validate: zodValidator(z.string().trim()) });
    const form = createForm(object({ a: spec }));
    form.child('a').send({ type: 'set', value: ' b ' });
    expect(form.getValue().a).toBe(' b ');
    expectTypeOf(form.getValue().a).toEqualTypeOf<string>();
  });
});
