import { describe, expect, it, vi } from 'vitest';

import { createField } from '../src/core/index';

const toNumber = (incoming: unknown) => Number(incoming);

describe('updater', () => {
  it('preprocesses changed, set and hydrated values', () => {
    const field = createField({ default: 0, updater: toNumber });

    field.send({ type: 'change', value: '5' });
    expect(field.getSnapshot().context.inFlight).toBe(5);
    field.send({ type: 'set', value: '6' });
    expect(field.getSnapshot().context.current).toBe(6);
    field.send({ type: 'hydrate', value: '7' });
    expect(field.getSnapshot().context.defaultValue).toBe(7);
  });

  it('runs once per event', () => {
    const updater = vi.fn(toNumber);
    const field = createField({ default: 0, updater });
    field.send({ type: 'set', value: '5' });

    expect(updater).toHaveBeenCalledTimes(1);
  });
});

describe('comparer', () => {
  const isEqual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

  it('skips a change that compares equal', () => {
    const validate = vi.fn(() => undefined);
    const field = createField({ default: 'a', isEqual, validate });
    field.send({ type: 'set', value: 'A' });

    expect(field.getSnapshot().context.inFlight).toBe('a');
    expect(validate).not.toHaveBeenCalled();
  });

  it('decides dirty', () => {
    const field = createField({
      default: { id: 1 },
      isEqual: (a, b) => a.id === b.id,
    });
    field.send({ type: 'change', value: { id: 2 } });
    expect(field.getSnapshot().context.isDirty).toBe(true);
  });
});

describe('validator', () => {
  it('receives the default and dependency values', () => {
    const validate = vi.fn(() => undefined);
    const field = createField({ default: 'a', validate }, { getDependencies: () => [1] });
    field.send({ type: 'set', value: 'b' });

    expect(validate).toHaveBeenCalledWith('b', { defaultValue: 'a', dependencies: [1] });
  });

  it('turns a thrown error into a failed validation', () => {
    const field = createField({
      default: 'a',
      validate: () => {
        throw new Error('boom');
      },
    });
    field.send({ type: 'set', value: 'b' });

    expect(field.getSnapshot().context.errors.sync).toBe('boom');
    expect(field.getSnapshot().context.current).toBe('a');
  });
});
