import { describe, expect, it, vi } from 'vitest';

import { createField } from '../src/core/index';

const toNumber = (incoming: unknown) => {
  const value = Number(incoming);
  if (Number.isNaN(value)) {
    throw new Error('Not a number');
  }
  return value;
};

const boom = (): never => {
  throw new Error('boom');
};

describe('a throwing updater', () => {
  it('keeps the raw input, reports it and leaves current alone', () => {
    const validate = vi.fn(() => undefined);
    const field = createField({ default: 0, updater: toNumber, validate });
    field.send({ type: 'set', value: 'x' });
    field.send({ type: 'validate' });

    expect(field.getSnapshot().status).toBe('active');
    expect(field.getSnapshot().context).toMatchObject({ inFlight: 'x', current: 0 });
    expect(field.getSnapshot().context.errors.updater).toBe('Not a number');
    expect(validate).not.toHaveBeenCalled();
  });

  it('recovers on the next good value', () => {
    const field = createField({ default: 0, updater: toNumber });
    field.send({ type: 'set', value: 'x' });
    field.send({ type: 'set', value: '2' });

    expect(field.getSnapshot().context.current).toBe(2);
    expect(field.getSnapshot().context.errors.updater).toBeUndefined();
  });

  it('keeps all three values when it throws on hydrate', () => {
    const field = createField({ default: 1, updater: toNumber });
    field.send({ type: 'hydrate', value: 'x' });

    expect(field.getSnapshot().context).toMatchObject({ defaultValue: 1, inFlight: 1, current: 1 });
    expect(field.getSnapshot().context.errors.updater).toBe('Not a number');
  });
});

describe('a throwing comparer', () => {
  it('stores the value, reports it and leaves current alone', () => {
    const field = createField({ default: 'a', isEqual: boom });
    field.send({ type: 'set', value: 'b' });

    expect(field.getSnapshot().status).toBe('active');
    expect(field.getSnapshot().context).toMatchObject({ inFlight: 'b', current: 'a' });
    expect(field.getSnapshot().context.errors.comparer).toBe('boom');
  });
});

describe('a throwing reaction', () => {
  it('reports it without touching the values, and clears on the next success', () => {
    let shouldThrow = true;
    const field = createField({ default: 'a', react: () => (shouldThrow ? boom() : 'b') });
    field.send({ type: 'dependency.changed' });
    expect(field.getSnapshot().status).toBe('active');
    expect(field.getSnapshot().context.errors.reaction).toBe('boom');
    field.send({ type: 'validate' });
    expect(field.getSnapshot().context.current).toBe('a');

    shouldThrow = false;
    field.send({ type: 'dependency.changed' });
    expect(field.getSnapshot().context.current).toBe('b');
    expect(field.getSnapshot().context.errors.reaction).toBeUndefined();
  });
});
