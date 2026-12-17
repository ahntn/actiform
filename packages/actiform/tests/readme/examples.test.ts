// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

describe('README examples', () => {
  it('the core example submits and computes the row total', async () => {
    const { form, result } = await import('./core');

    expect(result).toBe('success');
    expect(form.getValue().lines[0]).toEqual({ qty: 1, price: 4, total: 4 });
  });

  it('the other examples load', async () => {
    const { NameForm } = await import('./quickstart');
    const { SignUpForm } = await import('./react');
    const { login } = await import('./zod');

    expect(NameForm).toBeTypeOf('function');
    expect(SignUpForm).toBeTypeOf('function');
    expect(login.kind).toBe('object');
  });
});
