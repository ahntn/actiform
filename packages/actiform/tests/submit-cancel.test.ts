import { describe, expect, it, vi } from 'vitest';

import { createForm, field, object } from '../src/core/index';
import { never } from './helpers/never';
import { tick } from './helpers/tick';

const makeForm = (onCheck: (signal: AbortSignal) => void = () => undefined) =>
  createForm(
    object({
      name: field({
        default: 'Ada',
        validateAsync: (_value, { signal }) => {
          onCheck(signal);
          return never();
        },
      }),
    }),
  );

const hang = () => createForm(object({ name: field({ default: 'Ada' }) }));

describe('cancel', () => {
  it('aborts running checks while validating, unlocks and returns to idle', async () => {
    const signals: AbortSignal[] = [];
    const form = makeForm((signal) => signals.push(signal));
    const handler = vi.fn();
    const result = form.submit(handler);
    await tick();
    form.cancel();

    await expect(result).resolves.toBe('cancelled');
    expect(signals[0]?.aborted).toBe(true);
    expect(handler).not.toHaveBeenCalled();
    expect(form.submission.getSnapshot().status).toBe('idle');
    expect(form.child('name').getSnapshot().context.isPending).toBe(true);
    form.child('name').send({ type: 'set', value: 'Grace' });
    expect(form.child('name').getSnapshot().context.inFlight).toBe('Grace');
  });

  it('aborts the handler and ignores its late result', async () => {
    const form = hang();
    let signal: AbortSignal | undefined;
    let finish: () => void = () => undefined;
    const result = form.submit((_values, context) => {
      signal = context.signal;
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    await tick();
    form.cancel();
    finish();
    await tick();

    await expect(result).resolves.toBe('cancelled');
    expect(signal?.aborted).toBe(true);
    expect(form.submission.getSnapshot().status).toBe('idle');
  });

  it('does nothing when no submit is running', async () => {
    const signals: AbortSignal[] = [];
    const form = makeForm((signal) => signals.push(signal));
    form.child('name').send({ type: 'set', value: 'x' });
    await tick();
    form.cancel();
    expect(signals[0]?.aborted).toBe(false);
  });

  it('is ignored when sent to a field of a locked form', () => {
    const form = makeForm();
    void form.submit(vi.fn());
    form.child('name').send({ type: 'cancel' });
    expect(form.child('name').getFlags().checking).toBe(true);
  });
});

describe('reset, hydrate and destroy during a submit', () => {
  it('reset cancels, unlocks and forgets the attempts', async () => {
    const form = hang();
    const result = form.submit(never);
    form.send({ type: 'reset' });
    await expect(result).resolves.toBe('cancelled');
    expect(form.submission.getSnapshot()).toMatchObject({ status: 'idle', attempts: 0 });
  });

  it('hydrate cancels and then applies', async () => {
    const form = hang();
    const result = form.submit(never);
    form.send({ type: 'hydrate', value: { name: 'Saved' } });
    await expect(result).resolves.toBe('cancelled');
    expect(form.getValue().name).toBe('Saved');
  });

  it('reset after success returns to idle', async () => {
    const form = hang();
    await form.submit(vi.fn());
    form.send({ type: 'reset' });
    expect(form.submission.getSnapshot()).toMatchObject({ status: 'idle', attempts: 0 });
  });

  it('destroy resolves the running submit, and later ones, as cancelled', async () => {
    const form = hang();
    const result = form.submit(never);
    form.destroy();
    await expect(result).resolves.toBe('cancelled');
    await expect(form.submit(vi.fn())).resolves.toBe('cancelled');
  });
});
