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
});
