import { describe, expectTypeOf, it } from 'vitest';

import { array, createForm, field, getField, object, type FieldNode } from '../src/core/index';

// Checked by `pnpm typecheck`. At run time these assertions do nothing.
const form = createForm(
  object({
    name: field({ default: '' }),
    items: array({
      item: object({
        qty: field({ default: 1 }),
        total: field({
          default: 0,
          dependsOn: ({ path }) => [path<number>('qty'), 'name'],
          react: (values, current) => {
            expectTypeOf(values).toEqualTypeOf<readonly [number, unknown]>();
            return values[0] + current;
          },
        }),
      }),
    }),
  }),
);

describe('types', () => {
  it('follow the definition', () => {
    expectTypeOf(form.getValue()).toEqualTypeOf<{
      name: string;
      items: { qty: number; total: number }[];
    }>();
    expectTypeOf(form.child('name')).toEqualTypeOf<FieldNode<string>>();
    expectTypeOf(getField(form, 'items.0.qty')).toEqualTypeOf<FieldNode<number> | undefined>();
    expectTypeOf(getField(form, 'items')?.kind).toEqualTypeOf<'array' | undefined>();
    expectTypeOf<ReturnType<typeof getField<typeof form, 'nope'>>>().toEqualTypeOf<undefined>();
  });

  it('reject wrong keys and values', () => {
    const misuse = () => {
      // @ts-expect-error -- no such key
      form.child('nope');
      // @ts-expect-error -- wrong value type
      form.send({ type: 'set', value: { name: 1 } });
    };
    expectTypeOf(misuse).toBeFunction();
  });
});
