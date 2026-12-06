import { describe, expect, it } from 'vitest';

import { createSession } from '../src/session';
import { describeForm, getState } from '../src/tools';
import { makeSpec } from './helpers/sample-form';

const setup = () => {
  const spec = makeSpec();
  return { spec, session: createSession(spec) };
};

describe('describe_form', () => {
  it('lists only the declared fields, in declaration order', () => {
    const { session } = setup();
    const paths = describeForm(session).fields.map((f) => f.path);
    expect(paths).toEqual(['name', 'email', 'plan', 'token', 'address.city']);
  });

  it('reports title, type, options and required flags', () => {
    const { session } = setup();
    const result = describeForm(session);
    expect(result).toMatchObject({ title: 'Sign up', description: 'Create an account.' });
    const plan = result.fields.find((f) => f.path === 'plan');
    expect(plan).toMatchObject({ type: 'string', options: ['free', 'pro'], required: false });
    expect(result.fields.find((f) => f.path === 'name')?.required).toBe(true);
  });

  it('reads length constraints from the schema, and none when there is no schema', () => {
    const { session } = setup();
    const { fields } = describeForm(session);
    expect(fields.find((f) => f.path === 'name')?.constraints).toEqual({
      minLength: 2,
      maxLength: 40,
    });
    expect(fields.find((f) => f.path === 'email')?.constraints).toMatchObject({
      format: 'email',
    });
    expect(fields.find((f) => f.path === 'plan')?.constraints).toBeUndefined();
  });

  it('starts unchecked, then shows the engine verdict after a value is set', () => {
    const { spec, session } = setup();
    expect(describeForm(session).fields[0]?.validation).toEqual({
      status: 'unchecked',
      errors: [],
    });

    const name = session.fields[0]?.node;
    name?.send({ type: 'set', value: 'A' });
    expect(spec.form.getValue().name).toBe('');
    expect(describeForm(session).fields[0]?.validation.status).toBe('invalid');
    expect(describeForm(session).fields[0]?.validation.errors).toHaveLength(1);

    name?.send({ type: 'set', value: 'Ada' });
    expect(describeForm(session).fields[0]).toMatchObject({
      value: 'Ada',
      validation: { status: 'valid', errors: [] },
    });
  });

  it('never shows the value of a sensitive field, nor quotes it in an error', () => {
    const { session } = setup();
    const token = session.fields.find((f) => f.path === 'token')?.node;
    token?.send({ type: 'set', value: 'abc' });
    expect(describeForm(session).fields.find((f) => f.path === 'token')).toMatchObject({
      sensitive: true,
      validation: { status: 'invalid', errors: ['"[redacted]" is too short'] },
    });

    token?.send({ type: 'set', value: 'abcdefgh' });
    const shown = describeForm(session).fields.find((f) => f.path === 'token');
    expect(shown?.value).toBe('[redacted]');
    expect(JSON.stringify(describeForm(session))).not.toContain('abcdefgh');
  });

  it('does not expose a field that was not declared', () => {
    const { session } = setup();
    const text = JSON.stringify(describeForm(session)) + JSON.stringify(getState(session));
    expect(text).not.toContain('hidden');
    expect(text).not.toContain('internal');
  });
});

describe('get_state', () => {
  it('returns every declared value, no errors and an idle submit at the start', () => {
    const { session } = setup();
    expect(getState(session)).toEqual({
      values: { name: '', email: '', plan: 'free', token: '', 'address.city': '' },
      errors: [],
      formErrors: [],
      dirty: false,
      submit: { status: 'idle', attempts: 0, pending: null },
    });
  });

  it('lists errors by path and marks the form dirty', () => {
    const { session } = setup();
    session.fields[1]?.node.send({ type: 'set', value: 'nope' });
    const state = getState(session);
    expect(state.errors).toHaveLength(1);
    expect(state.errors[0]?.path).toBe('email');
    expect(state.values.email).toBe('');
    session.fields[0]?.node.send({ type: 'set', value: 'Ada' });
    expect(getState(session)).toMatchObject({ dirty: true, values: { name: 'Ada' } });
  });

  it('redacts sensitive values', () => {
    const { session } = setup();
    session.fields[3]?.node.send({ type: 'set', value: 'abcdefgh' });
    const state = getState(session);
    expect(state.values.token).toBe('[redacted]');
    expect(JSON.stringify(state)).not.toContain('abcdefgh');
  });
});

describe('createSession', () => {
  const withFields = (fields: Record<string, { type: 'string'; label: string }>) => ({
    ...makeSpec(),
    fields,
  });

  it('rejects a path that is not in the form', () => {
    expect(() => createSession(withFields({ nope: { type: 'string', label: 'x' } }))).toThrow(
      /not in the form/,
    );
    expect(() =>
      createSession(withFields({ 'name.deeper': { type: 'string', label: 'x' } })),
    ).toThrow(/below a field/);
  });

  it('rejects an object, and anything in an array', () => {
    expect(() => createSession(withFields({ address: { type: 'string', label: 'x' } }))).toThrow(
      /not a field/,
    );
    expect(() => createSession(withFields({ 'tags.0': { type: 'string', label: 'x' } }))).toThrow(
      /Arrays are not supported/,
    );
  });
});
