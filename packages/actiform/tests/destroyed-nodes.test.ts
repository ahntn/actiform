import { describe, expect, it, vi } from 'vitest';

import { array, createForm, field, object } from '../src/core/index';

const makeForm = () =>
  createForm(
    object({
      items: array({
        item: object({ qty: field({ default: 1 }) }),
        default: [{}],
      }),
    }),
  );

describe('destroyed nodes', () => {
  it('say so, and tell their listeners', () => {
    const form = makeForm();
    const items = form.child('items');
    const row = items.rows()[0];
    const qty = row?.node.child('qty');
    const heard = vi.fn(() => qty?.isDestroyed);
    qty?.subscribe(heard);
    expect(qty?.isDestroyed).toBe(false);

    items.remove(row?.uid ?? '');

    expect(heard).toHaveLastReturnedWith(true);
  });

  it('create only destroyed children, and ignore changes', () => {
    const form = createForm(
      object({
        items: array({
          item: object({
            qty: field({ default: 1 }),
            tags: array({ item: field({ default: '' }), default: ['a'] }),
          }),
          default: [{}],
        }),
      }),
    );
    const items = form.child('items');
    const row = items.rows()[0];
    const tags = row?.node.child('tags');
    items.remove(row?.uid ?? '');

    const qty = row?.node.child('qty');
    expect(qty?.isDestroyed).toBe(true);
    expect(row?.node.child('qty')).toBe(qty);
    expect(tags?.rows()[0]?.node.isDestroyed).toBe(true);
    expect(tags?.append('b')).toBeUndefined();

    qty?.send({ type: 'change', value: 9 });
    expect(qty?.getValue()).toBe(1);
  });

  it('include everything after the form is destroyed', () => {
    const form = makeForm();
    form.destroy();

    expect(form.child('items').isDestroyed).toBe(true);
    expect(form.child('items').append()).toBeUndefined();
  });
});
