import { describe, expect, it, vi } from 'vitest';

import { createField } from '../src/core/index';

const required = (value: string) => (value === '' ? 'Required' : undefined);

describe('external errors', () => {
  const withServerError = () => {
    const field = createField({ default: 'a', validate: required });
    field.send({ type: 'setError', error: 'Taken' });
    return field;
  };

  it('are cleared when the user edits', () => {
    const field = withServerError();
    field.send({ type: 'change', value: 'b' });
    expect(field.getSnapshot().context.errors.external).toBeUndefined();
  });

  it('are cleared when code sets a different value', () => {
    const field = withServerError();
    field.send({ type: 'set', value: 'b' });
    expect(field.getSnapshot().context.errors.external).toBeUndefined();
  });

  it('survive validation and do not block promotion', () => {
    const field = createField({ default: 'a', validate: required });
    field.send({ type: 'change', value: 'b' });
    field.send({ type: 'setError', error: 'Taken' });
    field.send({ type: 'validate' });

    expect(field.getSnapshot().context.errors.external).toBe('Taken');
    expect(field.getSnapshot().context.current).toBe('b');
  });

  it('can be cleared from code without touching other errors', () => {
    const field = withServerError();
    field.send({ type: 'set', value: '' });
    field.send({ type: 'setError', error: 'Taken' });
    field.send({ type: 'clearError' });

    expect(field.getSnapshot().context.errors).toEqual({ sync: 'Required' });
  });
});

describe('form lock', () => {
  const locked = () => createField({ default: 'a' }, { isLocked: () => true });

  it.each(['change', 'set'] as const)('ignores %s', (type) => {
    const field = locked();
    field.send({ type, value: 'b' });
    expect(field.getSnapshot().context.inFlight).toBe('a');
  });

  it('ignores blur', () => {
    const field = locked();
    field.send({ type: 'blur' });
    expect(field.getSnapshot().value.touch).toBe('untouched');
  });

  it('still validates, because submit relies on it', () => {
    const validate = vi.fn(required);
    const field = createField({ default: '', validate }, { isLocked: () => true });
    field.send({ type: 'validate' });
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('is read at the time of each event', () => {
    let isLocked = true;
    const field = createField({ default: 'a' }, { isLocked: () => isLocked });
    isLocked = false;
    field.send({ type: 'change', value: 'b' });
    expect(field.getSnapshot().context.inFlight).toBe('b');
  });
});
