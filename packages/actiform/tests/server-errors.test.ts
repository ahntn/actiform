import { describe, expect, it } from 'vitest';

import { array, createForm, field, object, SubmitError } from '../src/core/index';
import { tick } from './helpers/tick';

const makeForm = () =>
  createForm(
    object({
      user: object({ email: field({ default: 'a@example.test' }) }),
      items: array({ item: object({ qty: field({ default: 1 }) }), default: [{}, {}] }),
    }),
  );

const rejectWith = (details: ConstructorParameters<typeof SubmitError>[0]) => () =>
  Promise.reject(new SubmitError(details));

describe('server errors', () => {
  it('lands on fields, objects and arrays by absolute path', async () => {
    const form = makeForm();
    const result = form.submit(
      rejectWith({ fields: { 'items.1.qty': 'Too many', user: 'Blocked', items: 'Full' } }),
    );
    await expect(result).resolves.toBe('error');

    const items = form.child('items');
    expect(items.child(1)?.child('qty').getSnapshot().context.errors.external).toBe('Too many');
    expect(items.getSnapshot().context.errors.external).toBe('Full');
    expect(form.child('user').getSnapshot().context.errors.external).toBe('Blocked');
    expect(form.submission.getSnapshot()).toMatchObject({
      status: 'error',
      error: undefined,
      firstInvalidPath: 'user',
    });
    expect(form.getSummary().isValid).toBe(false);
  });

  it('turns unknown paths into the form error', async () => {
    const form = makeForm();
    await form.submit(
      rejectWith({
        form: 'Not saved',
        fields: { nope: 'A', 'items.9.qty': 'B', 'user.email.x': 'C', '': 'D' },
      }),
    );
    expect(form.submission.getSnapshot().error).toBe('Not saved; A; B; C; D');
  });

  it('does not block the next submit', async () => {
    const form = makeForm();
    await form.submit(rejectWith({ fields: { user: 'Blocked', 'items.0.qty': 'No' } }));
    await expect(form.submit(() => undefined)).resolves.toBe('success');
  });

  it('is dropped when the submit was cancelled first', async () => {
    const form = makeForm();
    let fail: () => void = () => undefined;
    const result = form.submit(
      () =>
        new Promise<void>((_resolve, reject) => {
          fail = () => {
            reject(new SubmitError({ fields: { user: 'Late' } }));
          };
        }),
    );
    await tick();
    form.cancel();
    fail();
    await tick();

    await expect(result).resolves.toBe('cancelled');
    expect(form.child('user').getSnapshot().context.errors.external).toBeUndefined();
  });
});
