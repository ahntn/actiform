import { describe, expect, it, vi } from 'vitest';

import { createForm, field, object } from '../src/core/index';
import { tick } from './helpers/tick';

describe('a direct restore', () => {
  it('is heard by ancestors without running their validators', async () => {
    const validate = vi.fn(() => undefined);
    const form = createForm(object({ a: object({ b: field({ default: 'x' }) }, { validate }) }));
    const b = form.child('a').child('b');
    await tick();
    const heard = vi.fn();
    form.subscribe(heard);

    b.send({ type: 'hydrate', value: 'y' });
    await tick();

    expect(heard).toHaveBeenCalled();
    expect(form.getValue()).toEqual({ a: { b: 'y' } });
    expect(validate).not.toHaveBeenCalled();
  });
});
