import { describe, expect, it } from 'vitest';

import { createSession } from '../src/session';
import { setField, validate } from '../src/tools';
import { fieldAt } from './helpers/field-at';
import { makeSpec } from './helpers/sample-form';
import { makeTrickySpec } from './helpers/tricky-form';

describe('validate', () => {
  it('finds problems in fields nobody has touched yet, with their paths', async () => {
    const session = createSession(makeSpec());
    const result = await validate(session);
    expect(result.valid).toBe(false);
    expect(result.problems.map((p) => p.path).sort()).toEqual(['email', 'name', 'token']);
  });

  it('is valid once every problem is fixed', async () => {
    const session = createSession(makeSpec());
    await setField(session, { path: 'name', value: 'Ada' });
    await setField(session, { path: 'email', value: 'ada@example.com' });
    await setField(session, { path: 'token', value: 'abcdefgh' });
    expect(await validate(session)).toEqual({ valid: true, problems: [] });
  });

  it('does not quote a sensitive value in a problem', async () => {
    const session = createSession(makeSpec());
    await setField(session, { path: 'token', value: 'secret1' });
    expect(JSON.stringify(await validate(session))).not.toContain('secret1');
  });

  it('reports a rule across two fields at the form level', async () => {
    const session = createSession(makeTrickySpec());
    await setField(session, { path: 'end', value: 0 });
    const result = await validate(session);
    expect(result).toEqual({
      valid: false,
      problems: [{ path: '', message: 'end must not be before start' }],
    });
    await setField(session, { path: 'end', value: 9 });
    expect((await validate(session)).valid).toBe(true);
  });

  it('waits for async checks', async () => {
    const spec = makeTrickySpec({ slowMs: 30 });
    const session = createSession(spec);
    fieldAt(spec.form, 'username').send({ type: 'set', value: 'taken' });
    const result = await validate(session);
    expect(result.problems).toEqual([{ path: 'username', message: 'That username is taken' }]);
  });

  it('is never "valid" while a check is still running', async () => {
    const session = createSession(makeTrickySpec({ slowMs: 300, timeoutMs: 20 }));
    const result = await validate(session);
    expect(result.valid).toBe(false);
  });

  it('says so when something the agent cannot set is invalid', async () => {
    const spec = makeSpec();
    const session = createSession(spec);
    await setField(session, { path: 'name', value: 'Ada' });
    await setField(session, { path: 'email', value: 'ada@example.com' });
    await setField(session, { path: 'token', value: 'abcdefgh' });
    // Reaches a field the agent has no path to, as a form author's mistake might.
    fieldAt(spec.form, 'hidden').send({ type: 'setError', error: 'internal problem' });
    const result = await validate(session);
    expect(result.valid).toBe(false);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]?.path).toBe('');
    expect(result.problems[0]?.message).toMatch(/cannot set/);
    expect(JSON.stringify(result)).not.toContain('internal problem');
  });
});
