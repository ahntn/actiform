import { describe, expect, it } from 'vitest';

import { ToolInputError } from '../src/input';
import { createSession } from '../src/session';
import { getState, setField } from '../src/tools';
import { fieldAt } from './helpers/field-at';
import { makeSpec } from './helpers/sample-form';
import { makeTrickySpec } from './helpers/tricky-form';

const setup = () => {
  const spec = makeSpec();
  return { spec, session: createSession(spec) };
};

describe('set_field', () => {
  it('accepts a valid value and the form holds it', async () => {
    const { spec, session } = setup();
    const result = await setField(session, { path: 'name', value: 'Ada' });
    expect(result).toMatchObject({
      path: 'name',
      accepted: true,
      value: 'Ada',
      validation: { status: 'valid', errors: [] },
    });
    expect(spec.form.getValue().name).toBe('Ada');
  });

  it('rejects an invalid value, shows the engine errors and keeps the earlier value', async () => {
    const { spec, session } = setup();
    await setField(session, { path: 'name', value: 'Ada' });
    const result = await setField(session, { path: 'name', value: 'A' });
    expect(result.accepted).toBe(false);
    expect(result.value).toBe('Ada');
    expect(result.validation.status).toBe('invalid');
    expect(result.validation.errors.length).toBeGreaterThan(0);
    expect(spec.form.getValue().name).toBe('Ada');
    expect(getState(session).errors[0]?.path).toBe('name');
  });

  it('lets a later valid value replace a rejected one', async () => {
    const { session } = setup();
    await setField(session, { path: 'email', value: 'not-an-email' });
    const fixed = await setField(session, { path: 'email', value: 'ada@example.com' });
    expect(fixed).toMatchObject({ accepted: true, value: 'ada@example.com' });
    expect(getState(session).errors).toEqual([]);
  });

  it('rejects a value outside the options without touching the form', async () => {
    const { spec, session } = setup();
    const result = await setField(session, { path: 'plan', value: 'enterprise' });
    expect(result).toMatchObject({
      accepted: false,
      value: 'free',
      validation: { status: 'invalid', errors: ['Must be one of: free, pro.'] },
    });
    expect(spec.form.getValue().plan).toBe('free');
    expect((await setField(session, { path: 'plan', value: 'pro' })).accepted).toBe(true);
  });

  it('sets a nested field by its dotted path', async () => {
    const { spec, session } = setup();
    await setField(session, { path: 'address.city', value: 'Oslo' });
    expect(fieldAt(spec.form, 'address.city').getValue()).toBe('Oslo');
  });

  it('does not echo a sensitive value, in the answer or in an error', async () => {
    const { session } = setup();
    const short = await setField(session, { path: 'token', value: 'abc' });
    expect(short.accepted).toBe(false);
    expect(JSON.stringify(short)).not.toContain('abc"');
    const good = await setField(session, { path: 'token', value: 'abcdefgh' });
    expect(good).toMatchObject({ accepted: true, value: '[redacted]' });
    expect(JSON.stringify(good)).not.toContain('abcdefgh');
  });

  describe('input that is not acceptable at all', () => {
    const expectInputError = async (path: string, value: unknown, message: RegExp) => {
      const { spec, session } = setup();
      const before = spec.form.getValue();
      await expect(setField(session, { path, value })).rejects.toThrow(ToolInputError);
      await expect(setField(session, { path, value })).rejects.toThrow(message);
      expect(spec.form.getValue()).toEqual(before);
    };

    it('wrong type: a number for a string field', () =>
      expectInputError('name', 42, /takes a string, but you sent a number/));
    it('wrong type: text for a number field', async () => {
      const spec = makeTrickySpec();
      const session = createSession(spec);
      await expect(setField(session, { path: 'start', value: '3' })).rejects.toThrow(
        /Send a JSON number/,
      );
      expect(spec.form.getValue().start).toBe(1);
    });
    it('null and objects', async () => {
      await expectInputError('name', null, /you sent a object/);
      await expectInputError('name', { a: 1 }, /you sent a object/);
    });
    it('a non-finite number', async () => {
      const session = createSession(makeTrickySpec());
      await expect(setField(session, { path: 'start', value: Infinity })).rejects.toThrow(/finite/);
    });
    it('control characters', () => expectInputError('name', 'Ada\u0000', /control characters/));
    it('text that is far too long', () =>
      expectInputError('name', 'a'.repeat(10_001), /limited to 10000/));
    it('a path that is not declared, undeclared or invented', async () => {
      const { session } = setup();
      const hidden = await setField(session, { path: 'hidden', value: 'x' }).catch(
        (error: unknown) => (error as Error).message,
      );
      const invented = await setField(session, { path: 'nothing', value: 'x' }).catch(
        (error: unknown) => (error as Error).message,
      );
      expect(hidden).toBe(invented);
      expect(hidden).toMatch(/no such field/);
    });
    it('names that exist on every object', async () => {
      for (const path of ['__proto__', 'constructor', 'toString', 'address']) {
        const { session } = setup();
        await expect(setField(session, { path, value: 'x' })).rejects.toThrow(/no such field/);
      }
    });
    it('keeps newlines and tabs, which are ordinary text', async () => {
      const { session } = setup();
      const result = await setField(session, { path: 'address.city', value: 'a\n\tb' });
      expect(result.accepted).toBe(true);
    });
  });

  it('reports another field that changed because of this one', async () => {
    const session = createSession(makeTrickySpec());
    const result = await setField(session, { path: 'country', value: 'DE' });
    expect(result).toMatchObject({ accepted: true });
    expect(result.changedDependents).toEqual([{ path: 'currency', value: 'EUR' }]);
    expect((await setField(session, { path: 'country', value: 'US' })).changedDependents).toEqual(
      [],
    );
  });

  it('waits for an async check and reports its verdict', async () => {
    const session = createSession(makeTrickySpec({ slowMs: 30 }));
    const taken = await setField(session, { path: 'username', value: 'taken' });
    expect(taken).toMatchObject({
      accepted: false,
      validation: { status: 'invalid', errors: ['That username is taken'] },
    });
    expect((await setField(session, { path: 'username', value: 'ada' })).accepted).toBe(true);
  });

  it('says so when a check outlasts the wait, and is not accepted', async () => {
    const session = createSession(makeTrickySpec({ slowMs: 300, timeoutMs: 20 }));
    const result = await setField(session, { path: 'username', value: 'ada' });
    expect(result).toMatchObject({ accepted: false, validation: { status: 'checking' } });
    expect(result.notice).toMatch(/did not finish/);
  });

  it('changes nothing while the form is being submitted', async () => {
    const { spec, session } = setup();
    // A handler that never finishes keeps the form in "submitting".
    await setField(session, { path: 'name', value: 'Ada' });
    await setField(session, { path: 'email', value: 'ada@example.com' });
    await setField(session, { path: 'token', value: 'abcdefgh' });
    void spec.form.submit(() => new Promise(() => {}));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(spec.form.submission.getSnapshot().status).toBe('submitting');

    const result = await setField(session, { path: 'name', value: 'Grace' });
    expect(result.accepted).toBe(false);
    expect(result.notice).toMatch(/locked/);
    expect(spec.form.getValue().name).toBe('Ada');
    spec.form.cancel();
  });
});
