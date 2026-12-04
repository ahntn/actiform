import { afterEach, describe, expect, it, vi } from 'vitest';

import { createField, KEEP } from '../src/core/index';

const noError = () => vi.fn((): string | undefined => undefined);

afterEach(() => {
  vi.useRealTimers();
});

describe('dependency reaction', () => {
  it('sets and validates the returned value, even while locked', () => {
    const field = createField(
      { default: 0, react: (dependencies) => Number(dependencies[0]) * 2 },
      { getDependencies: () => [4], isLocked: () => true },
    );
    field.send({ type: 'dependency.changed' });

    expect(field.getSnapshot().context.current).toBe(8);
  });

  it('leaves a pristine field alone on KEEP', () => {
    const validate = noError();
    const field = createField({ default: 'a', validate, react: () => KEEP });
    field.send({ type: 'dependency.changed' });

    expect(field.getSnapshot().context.inFlight).toBe('a');
    expect(validate).not.toHaveBeenCalled();
  });

  it('revalidates on KEEP once the field has been validated', () => {
    const validate = noError();
    const field = createField({ default: 'a', validate, react: () => KEEP });
    field.send({ type: 'validate' });
    field.send({ type: 'dependency.changed' });

    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('wins over a pending edit', () => {
    vi.useFakeTimers();
    const validate = noError();
    const field = createField({
      default: 'a',
      validate,
      validateOn: { change: true },
      react: () => 'from reaction',
    });
    field.send({ type: 'change', value: 'typing' });
    field.send({ type: 'dependency.changed' });
    vi.runAllTimers();

    expect(field.getSnapshot().context.current).toBe('from reaction');
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('does not interrupt a pending edit on KEEP', () => {
    vi.useFakeTimers();
    const validate = noError();
    const field = createField({
      default: 'a',
      validate,
      validateOn: { change: true },
      react: () => KEEP,
    });
    field.send({ type: 'validate' });
    field.send({ type: 'change', value: 'typing' });
    field.send({ type: 'dependency.changed' });

    expect(field.getSnapshot().value.validity).toBe('waiting');
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('leaves an unchecked edit for blur to validate', () => {
    const validate = noError();
    const field = createField({ default: 'a', validate });
    field.send({ type: 'validate' });
    field.send({ type: 'change', value: 'typing' });
    field.send({ type: 'dependency.changed' });
    expect(validate).toHaveBeenCalledTimes(1);

    field.send({ type: 'blur' });
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('restarts a running check', () => {
    const signals: AbortSignal[] = [];
    const field = createField({
      default: 'a',
      validateAsync: (_value: string, context) => {
        signals.push(context.signal);
        return new Promise<undefined>(() => undefined);
      },
    });
    field.send({ type: 'validate' });
    field.send({ type: 'dependency.changed' });

    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
  });
});

describe('dependency removed', () => {
  it('revalidates a validated field without running the reaction', () => {
    const validate = noError();
    const react = vi.fn(() => 'b');
    const field = createField({ default: 'a', validate, react });
    field.send({ type: 'validate' });
    field.send({ type: 'dependency.removed' });

    expect(react).not.toHaveBeenCalled();
    expect(validate).toHaveBeenCalledTimes(2);
  });
});
