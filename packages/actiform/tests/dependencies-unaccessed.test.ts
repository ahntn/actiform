import { describe, expect, it, vi } from 'vitest';

import { array, createForm, field, getField, object } from '../src/core/index';
import { tick } from './helpers/tick';

const copy = (values: [number]) => values[0];

const line = object({
  price: field({ default: 0 }),
  total: field({ default: 0, dependsOn: ({ path }) => [path<number>('price')], react: copy }),
});

describe('a dependent that nothing has accessed', () => {
  it('still reacts, so submit sends the computed value', async () => {
    const form = createForm(
      object({
        price: field({ default: 0 }),
        box: object({ total: field({ default: 0, dependsOn: ['price'], react: copy }) }),
      }),
    );
    form.child('price').send({ type: 'set', value: 4 });
    const handler = vi.fn();
    await form.submit(handler);

    expect(handler.mock.calls[0]?.[0]).toEqual({ price: 4, box: { total: 4 } });
  });

  it.each([
    ['default', (form: ReturnType<typeof makeOrder>) => form.child('lines')],
    [
      'appended',
      (form: ReturnType<typeof makeOrder>) => {
        form.child('lines').append();
        return form.child('lines');
      },
    ],
    [
      'hydrated',
      (form: ReturnType<typeof makeOrder>) => {
        form.send({ type: 'hydrate', value: { lines: [{}, {}] } });
        return form.child('lines');
      },
    ],
  ])('reacts in a %s row to a dependency outside it', async (_kind, prepare) => {
    const form = makeOrder();
    const lines = prepare(form);
    form.child('rate').send({ type: 'set', value: 7 });
    await tick();

    expect(lines.getValue().map((row) => row.share)).toEqual(lines.getValue().map(() => 7));
    expect(lines.getValue().length).toBeGreaterThan(0);
  });

  it('reacts in a row written by set', async () => {
    const form = createForm(object({ lines: array({ item: line }) }));
    form.child('lines').send({ type: 'set', value: [{ price: 3 }] });
    await tick();

    expect(form.getValue().lines).toEqual([{ price: 3, total: 3 }]);
  });

  it('leaves fields without a reaction uncreated', () => {
    const validate = vi.fn(() => undefined);
    createForm(
      object({
        plain: field({ default: '', validate, validateOn: { mount: true } }),
        total: field({ default: 0, react: (_, current) => current }),
      }),
    );

    expect(validate).not.toHaveBeenCalled();
  });

  it('reports a loop between reactions in rows when the form is created', () => {
    expect(() =>
      createForm(
        object({
          list: array({
            item: field({ default: 0, dependsOn: ['mirror'], react: copy }),
            default: [0],
          }),
          mirror: field({ default: 0, dependsOn: ['list.0'], react: copy }),
        }),
      ),
    ).toThrow('loop');
  });
});

const makeOrder = () =>
  createForm(
    object({
      rate: field({ default: 0 }),
      lines: array({
        item: object({ share: field({ default: 0, dependsOn: ['rate'], react: copy }) }),
        default: [{}],
      }),
    }),
  );
