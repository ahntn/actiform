import { describe, expect, it } from 'vitest';

import { array, createForm, field, object } from '../src/core/index';
import { tick } from './helpers/tick';

const makeForm = () =>
  createForm(
    object({
      address: object({ city: field({ default: '' }) }, { validate: () => undefined }),
      tags: array({ item: field({ default: '' }) }),
    }),
  );

describe('external errors on objects and arrays', () => {
  it('marks the node and its parents invalid until cleared', async () => {
    const form = makeForm();
    const tags = form.child('tags');
    tags.send({ type: 'setError', error: 'No' });
    await tick();
    expect(tags.getSnapshot().context.errors.external).toBe('No');
    expect(form.getFlags().invalid).toBe(true);

    tags.send({ type: 'clearError' });
    await tick();
    expect(form.getFlags().invalid).toBe(false);
  });

  it('survives validate', async () => {
    const address = makeForm().child('address');
    address.send({ type: 'setError', error: 'No' });
    address.send({ type: 'validate' });
    await tick();
    expect(address.getSnapshot().context.errors.external).toBe('No');
  });

  it('is cleared by a commit below, with or without a validator', async () => {
    const form = makeForm();
    const address = form.child('address');
    form.send({ type: 'setError', error: 'Root' });
    address.send({ type: 'setError', error: 'No' });
    address.child('city').send({ type: 'set', value: 'Hue' });
    await tick();
    expect(address.getSnapshot().context.errors.external).toBeUndefined();
    expect(form.getSnapshot().context.errors.external).toBeUndefined();
  });

  it('is cleared by a row operation and by reset', () => {
    const form = makeForm();
    const tags = form.child('tags');
    tags.send({ type: 'setError', error: 'No' });
    tags.append('a');
    expect(tags.getSnapshot().context.errors.external).toBeUndefined();

    tags.send({ type: 'setError', error: 'No' });
    form.send({ type: 'reset' });
    expect(tags.getSnapshot().context.errors.external).toBeUndefined();
  });
});
