import { describe, expect, it, vi } from 'vitest';

import { createField } from '../src/core/index';

const required = (value: string) => (value === '' ? 'Required' : undefined);
const values = (field: ReturnType<typeof createField>) => {
  const { defaultValue, inFlight, current } = field.getSnapshot().context;
  return { defaultValue, inFlight, current };
};

describe('the three values', () => {
  it('trusts the default as current without validating it', () => {
    const validate = vi.fn(required);
    const field = createField({ default: '', validate });

    expect(values(field)).toEqual({ defaultValue: '', inFlight: '', current: '' });
    expect(field.getSnapshot().context.errors).toEqual({});
    expect(validate).not.toHaveBeenCalled();
  });

  it('moves only the in-flight value on change', () => {
    const field = createField({ default: 'a' });
    field.send({ type: 'change', value: 'b' });

    expect(values(field)).toEqual({ defaultValue: 'a', inFlight: 'b', current: 'a' });
    expect(field.getSnapshot().context.isDirty).toBe(true);
  });

  it('validates a set value immediately and promotes it', () => {
    const field = createField({ default: 'a', validate: required });
    field.send({ type: 'set', value: 'b' });

    expect(values(field)).toEqual({ defaultValue: 'a', inFlight: 'b', current: 'b' });
  });

  it('keeps the last good current when validation fails', () => {
    const field = createField({ default: 'a', validate: required });
    field.send({ type: 'set', value: '' });

    expect(values(field)).toEqual({ defaultValue: 'a', inFlight: '', current: 'a' });
    expect(field.getSnapshot().context.errors.sync).toBe('Required');
  });

  it('is not dirty once the value returns to the default', () => {
    const field = createField({ default: 'a' });
    field.send({ type: 'change', value: 'b' });
    field.send({ type: 'change', value: 'a' });

    expect(field.getSnapshot().context.isDirty).toBe(false);
  });

  it('restores the default on reset without validating', () => {
    const validate = vi.fn(required);
    const field = createField({ default: 'a', validate });
    field.send({ type: 'set', value: '' });
    validate.mockClear();
    field.send({ type: 'reset' });

    expect(values(field)).toEqual({ defaultValue: 'a', inFlight: 'a', current: 'a' });
    expect(field.getSnapshot().context.errors).toEqual({});
    expect(validate).not.toHaveBeenCalled();
  });

  it('replaces all three values on hydrate without validating', () => {
    const validate = vi.fn(required);
    const field = createField({ default: 'a', validate });
    field.send({ type: 'hydrate', value: '' });

    expect(values(field)).toEqual({ defaultValue: '', inFlight: '', current: '' });
    expect(validate).not.toHaveBeenCalled();
  });
});
