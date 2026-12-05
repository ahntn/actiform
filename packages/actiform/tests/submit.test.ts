import { describe, expect, it, vi } from 'vitest';

import { array, createForm, field, object } from '../src/core/index';
import { never } from './helpers/never';
import { tick } from './helpers/tick';

const required = (value: string) => (value === '' ? 'Required' : undefined);

const makeForm = () =>
  createForm(
    object({
      name: field({ default: 'Ada', validate: required }),
      items: array({
        item: object({ title: field({ default: '', validate: required }) }),
        default: [{ title: 'a' }],
      }),
    }),
  );

describe('submit', () => {
  it('passes the current values to the handler and ends in success', async () => {
    const form = makeForm();
    const handler = vi.fn();
    const statuses: string[] = [];
    form.submission.subscribe(() => statuses.push(form.submission.getSnapshot().status));

    await expect(form.submit(handler)).resolves.toBe('success');
    expect(handler.mock.calls[0]?.[0]).toEqual({ name: 'Ada', items: [{ title: 'a' }] });
    expect(statuses).toEqual(['validating', 'submitting', 'success']);
    expect(form.submission.getSnapshot().attempts).toBe(1);
  });

  it('validates fields nobody created and reports the first invalid path', async () => {
    const form = makeForm();
    form.child('items').append();
    const handler = vi.fn();

    await expect(form.submit(handler)).resolves.toBe('invalid');
    expect(handler).not.toHaveBeenCalled();
    expect(form.submission.getSnapshot()).toMatchObject({
      status: 'idle',
      firstInvalidPath: 'items.1.title',
    });
    expect(form.getSummary().isValid).toBe(false);
  });

  it('validates hydrated values of fields first created during the submit', async () => {
    const form = makeForm();
    form.send({ type: 'hydrate', value: { items: [{ title: 'b' }, { title: '' }] } });

    await expect(form.submit(vi.fn())).resolves.toBe('invalid');
    expect(form.submission.getSnapshot().firstInvalidPath).toBe('items.1.title');
    expect(form.getValue().items).toEqual([{ title: 'b' }, { title: '' }]);
  });

  it('commits an edit that was still waiting for its debounce', async () => {
    const form = createForm(
      object({ a: field({ default: '', validateOn: { change: true }, debounceMs: 10_000 }) }),
    );
    form.child('a').send({ type: 'change', value: 'typed' });
    const handler = vi.fn();
    await form.submit(handler);
    expect(handler.mock.calls[0]?.[0]).toEqual({ a: 'typed' });
  });

  it('waits for chained async checks and reactions before it gates', async () => {
    let release: () => void = () => undefined;
    const form = createForm(
      object({
        a: field({
          default: 1,
          validateAsync: () =>
            new Promise<undefined>((resolve) => {
              release = () => {
                resolve(undefined);
              };
            }),
        }),
        b: field({ default: 0, dependsOn: ['a'], react: ([a]) => Number(a) * 2 }),
        c: field({
          default: 0,
          dependsOn: ['b'],
          react: ([b]) => Number(b) * 2,
          validateAsync: (value) => Promise.resolve(value > 4 ? 'Too big' : undefined),
        }),
      }),
    );
    form.child('b').send({ type: 'blur' });
    form.child('c').send({ type: 'blur' });
    form.child('a').send({ type: 'change', value: 3 });

    const result = form.submit(vi.fn());
    await tick();
    release();
    await expect(result).resolves.toBe('invalid');
    expect(form.getValue().b).toBe(6);
    expect(form.submission.getSnapshot().firstInvalidPath).toBe('c');
  });

  it('runs object validators, and names the form itself with an empty path', async () => {
    const form = createForm(object({ a: field({ default: '' }) }, { validate: () => 'No' }));
    await expect(form.submit(vi.fn())).resolves.toBe('invalid');
    expect(form.submission.getSnapshot().firstInvalidPath).toBe('');
  });

  it('clears external errors from the last attempt', async () => {
    const form = makeForm();
    form.child('name').send({ type: 'setError', error: 'Taken' });
    form.child('items').send({ type: 'setError', error: 'No' });
    await expect(form.submit(vi.fn())).resolves.toBe('success');
  });

  it('returns the same promise while one is running', () => {
    const form = makeForm();
    const first = form.submit(never);
    expect(form.submit(never)).toBe(first);
    expect(form.submission.getSnapshot().attempts).toBe(1);
  });

  it('reports a thrown handler as a form error', async () => {
    const form = makeForm();
    const result = form.submit(() => Promise.reject(new Error('Offline')));
    await expect(result).resolves.toBe('error');
    expect(form.submission.getSnapshot()).toMatchObject({ status: 'error', error: 'Offline' });
  });

  it('reports a dependency loop found while creating fields', async () => {
    const form = createForm(
      object({
        items: array({
          item: object({
            v: field({ default: 0, dependsOn: ['items.1.w'] }),
            w: field({ default: 0, dependsOn: ['items.0.v'] }),
          }),
          default: [{}, {}],
        }),
      }),
    );
    const handler = vi.fn();
    await expect(form.submit(handler)).resolves.toBe('error');
    expect(handler).not.toHaveBeenCalled();
    expect(form.submission.getSnapshot().error).toContain('Dependency loop');
  });
});

describe('lock', () => {
  it('ignores user input, code values, blur, reset and hydrate while submitting', () => {
    const form = makeForm();
    const name = form.child('name');
    void form.submit(never);

    name.send({ type: 'change', value: 'x' });
    name.send({ type: 'set', value: 'x' });
    name.send({ type: 'blur' });
    name.send({ type: 'hydrate', value: 'x' });
    name.send({ type: 'reset' });
    form.child('items').send({ type: 'hydrate', value: [] });

    expect(form.getValue()).toEqual({ name: 'Ada', items: [{ title: 'a' }] });
    expect(name.getSnapshot().value.touch).toBe('untouched');
  });

  it('lets reactions through', async () => {
    let release: () => void = () => undefined;
    const form = createForm(
      object({
        a: field({
          default: 1,
          validateAsync: () =>
            new Promise<undefined>((resolve) => {
              release = () => {
                resolve(undefined);
              };
            }),
        }),
        b: field({ default: 0, dependsOn: ['a'], react: ([a]) => Number(a) + 1 }),
      }),
    );
    form.child('b');
    form.child('a').send({ type: 'change', value: 5 });
    const result = form.submit(vi.fn());
    release();
    await result;
    expect(form.getValue().b).toBe(6);
  });
});

describe('status after an outcome', () => {
  const submitted = async () => {
    const form = makeForm();
    await form.submit(() => Promise.reject(new Error('Offline')));
    return form;
  };

  it('returns to idle on a change or a row operation, and drops the form error', async () => {
    const form = await submitted();
    form.child('name').send({ type: 'change', value: 'Grace' });
    expect(form.submission.getSnapshot()).toMatchObject({ status: 'idle', error: undefined });

    const other = await submitted();
    other.child('items').append();
    expect(other.submission.getSnapshot().status).toBe('idle');
  });

  it('stays on blur and on a change that changes nothing', async () => {
    const form = await submitted();
    form.child('name').send({ type: 'blur' });
    form.child('name').send({ type: 'set', value: 'Ada' });
    expect(form.submission.getSnapshot().status).toBe('error');
  });

  it('keeps the snapshot serialisable and stable', async () => {
    const form = await submitted();
    const snapshot = form.submission.getSnapshot();
    expect(form.submission.getSnapshot()).toBe(snapshot);
    expect(form.getSummary()).toBe(form.getSummary());
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });
});
