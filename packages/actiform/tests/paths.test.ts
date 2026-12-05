import { describe, expect, it } from 'vitest';

import { array, createForm, field, getField, object } from '../src/core/index';

const form = createForm(
  object({ items: array({ item: object({ qty: field({ default: 1 }) }), default: [{}] }) }),
);

describe('getField', () => {
  it('finds the same node as walking down', () => {
    expect(getField(form, 'items.0.qty')).toBe(form.child('items').child(0)?.child('qty'));
  });

  it.each(['nope', 'items.5.qty', 'items.qty', 'items.0.qty.deeper'])(
    'returns undefined for %s',
    (path) => {
      expect(getField(form, path)).toBeUndefined();
    },
  );
});
