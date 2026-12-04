import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createField, type FieldActor } from '../src/core/index';

const DEBOUNCE_MS = 100;
const required = (value: string) => (value === '' ? 'Required' : undefined);
const validity = (field: FieldActor) => field.getSnapshot().value.validity;

const onChange = (validate = vi.fn(required)) => ({
  validate,
  field: createField({
    default: '',
    validate,
    validateOn: { change: true },
    debounceMs: DEBOUNCE_MS,
  }),
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('debounce', () => {
  it('waits for typing to pause before validating the latest value', () => {
    const { field, validate } = onChange();
    field.send({ type: 'change', value: 'a' });
    vi.advanceTimersByTime(DEBOUNCE_MS - 1);
    field.send({ type: 'change', value: 'ab' });
    vi.advanceTimersByTime(DEBOUNCE_MS - 1);

    expect(validity(field)).toBe('waiting');
    expect(validate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(validate).toHaveBeenCalledTimes(1);
    expect(field.getSnapshot().context.current).toBe('ab');
  });

  it('is flushed by blur', () => {
    const { field, validate } = onChange();
    field.send({ type: 'change', value: 'a' });
    field.send({ type: 'blur' });

    expect(field.getSnapshot().context.current).toBe('a');
    expect(validity(field)).toBe('settled');
    vi.runAllTimers();
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('is not used when the change mode is off', () => {
    const field = createField({ default: '', validate: required });
    field.send({ type: 'change', value: 'a' });

    expect(validity(field)).toBe('settled');
    expect(field.getSnapshot().context.current).toBe('');
  });
});

describe('blur', () => {
  it('marks the field touched until reset', () => {
    const field = createField({ default: '' });
    field.send({ type: 'blur' });
    expect(field.getSnapshot().value.touch).toBe('touched');
    field.send({ type: 'reset' });
    expect(field.getSnapshot().value.touch).toBe('untouched');
  });

  it('validates a value that has no result yet, once', () => {
    const validate = vi.fn(required);
    const field = createField({ default: '', validate });
    field.send({ type: 'blur' });
    field.send({ type: 'blur' });

    expect(validate).toHaveBeenCalledTimes(1);
    expect(field.getSnapshot().context.errors.sync).toBe('Required');
  });

  it('does not validate when the blur mode is off', () => {
    const validate = vi.fn(required);
    const field = createField({ default: '', validate, validateOn: { blur: false } });
    field.send({ type: 'blur' });

    expect(validate).not.toHaveBeenCalled();
  });
});

describe('mount and validate', () => {
  it('validates on creation only when the mount mode is on', () => {
    const validate = vi.fn(required);
    createField({ default: '', validate });
    expect(validate).not.toHaveBeenCalled();
    createField({ default: '', validate, validateOn: { mount: true } });
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('always validates on the validate event', () => {
    const field = createField({ default: '', validate: required, validateOn: { blur: false } });
    field.send({ type: 'validate' });

    expect(field.getSnapshot().context.errors.sync).toBe('Required');
  });

  it.each(['reset', 'hydrate'] as const)('%s cancels a pending debounce', (type) => {
    const { field, validate } = onChange();
    field.send({ type: 'change', value: 'a' });
    field.send(type === 'reset' ? { type } : { type, value: 'b' });
    vi.runAllTimers();

    expect(validate).not.toHaveBeenCalled();
  });

  it('validates a set value without waiting', () => {
    const { field, validate } = onChange();
    field.send({ type: 'set', value: 'a' });

    expect(validate).toHaveBeenCalledTimes(1);
    expect(field.getSnapshot().context.current).toBe('a');
  });
});
