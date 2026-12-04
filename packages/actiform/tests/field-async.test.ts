import { describe, expect, it } from 'vitest';

import { createField, type FieldActor } from '../src/core/index';

type Check = {
  value: string;
  signal: AbortSignal;
  resolve: (error?: string) => void;
  reject: (reason: Error) => void;
};

/** A field whose async checks finish only when the test says so. */
const setUp = (validate?: (value: string) => string | undefined) => {
  const checks: Check[] = [];
  const field = createField({
    default: '',
    ...(validate && { validate }),
    validateAsync: (value: string, context) =>
      new Promise<string | undefined>((resolve, reject) => {
        checks.push({ value, signal: context.signal, resolve, reject });
      }),
  });
  const check = (index: number): Check => {
    const found = checks[index];
    if (!found) {
      throw new Error(`No check ${String(index)}`);
    }
    return found;
  };
  return { field, checks, check };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const isChecking = (field: FieldActor) => field.getSnapshot().matches({ validity: 'checking' });

describe('async validation', () => {
  it('promotes the value only when the check passes', async () => {
    const { field, check } = setUp();
    field.send({ type: 'set', value: 'a' });
    expect(isChecking(field)).toBe(true);
    expect(field.getSnapshot().context.current).toBe('');

    check(0).resolve();
    await flush();
    expect(isChecking(field)).toBe(false);
    expect(field.getSnapshot().context.current).toBe('a');
  });

  it.each(['resolve', 'reject'] as const)(
    'keeps current when the check %ss an error',
    async (how) => {
      const { field, check } = setUp();
      field.send({ type: 'set', value: 'a' });
      if (how === 'resolve') {
        check(0).resolve('Taken');
      } else {
        check(0).reject(new Error('Taken'));
      }
      await flush();

      expect(field.getSnapshot().context.errors.async).toBe('Taken');
      expect(field.getSnapshot().context.current).toBe('');
    },
  );

  it('is skipped when the sync validator fails', () => {
    const { field, checks } = setUp(() => 'No');
    field.send({ type: 'set', value: 'a' });

    expect(checks).toHaveLength(0);
    expect(isChecking(field)).toBe(false);
  });

  it('is cancelled by a newer change', () => {
    const { field, check } = setUp();
    field.send({ type: 'set', value: 'a' });
    field.send({ type: 'change', value: 'ab' });

    expect(check(0).signal.aborted).toBe(true);
    expect(isChecking(field)).toBe(false);
  });

  it('drops the result for an old value', async () => {
    const { field, check } = setUp();
    field.send({ type: 'set', value: 'a' });
    field.send({ type: 'set', value: 'ab' });
    expect(check(0).signal.aborted).toBe(true);

    check(1).resolve();
    await flush();
    check(0).resolve('Stale');
    await flush();
    expect(field.getSnapshot().context.errors.async).toBeUndefined();
    expect(field.getSnapshot().context.current).toBe('ab');
  });

  it('does not restart when asked to validate while checking', () => {
    const { field, checks } = setUp();
    field.send({ type: 'set', value: 'a' });
    field.send({ type: 'validate' });
    field.send({ type: 'blur' });

    expect(checks).toHaveLength(1);
  });

  it.each(['reset', 'hydrate'] as const)('is cancelled by %s', (type) => {
    const { field, check } = setUp();
    field.send({ type: 'set', value: 'a' });
    field.send(type === 'reset' ? { type } : { type, value: 'b' });

    expect(check(0).signal.aborted).toBe(true);
    expect(isChecking(field)).toBe(false);
  });

  it('keeps functions out of the snapshot while a check is running', () => {
    const { field } = setUp();
    field.send({ type: 'set', value: 'a' });
    const { context } = field.getSnapshot();

    expect(structuredClone(context)).toEqual(context);
    const persisted = JSON.stringify(field.getPersistedSnapshot());
    expect(persisted).not.toContain('validateAsync');
  });
});
