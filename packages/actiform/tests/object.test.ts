import { describe, expect, it, vi } from 'vitest';

import { createForm, field, object } from '../src/core/index';
import { never } from './helpers/never';
import { tick } from './helpers/tick';

const toNumber = (incoming: unknown) => Number(incoming);

const makeForm = () =>
  createForm(
    object({
      name: field({ default: 'Ada' }),
      address: object({
        city: field({ default: '' }),
        geo: object({ zoom: field({ default: 1, updater: toNumber }) }),
      }),
    }),
  );

describe('object', () => {
  it('composes the defaults of children that do not exist yet', () => {
    expect(makeForm().getValue()).toEqual({
      name: 'Ada',
      address: { city: '', geo: { zoom: 1 } },
    });
  });

  it('returns the same child every time', () => {
    const form = makeForm();
    expect(form.child('address').child('city')).toBe(form.child('address').child('city'));
  });

  it('composes current values at any depth', () => {
    const form = makeForm();
    form.child('address').child('geo').child('zoom').send({ type: 'set', value: 4 });
    expect(form.getValue().address.geo.zoom).toBe(4);
  });

  it('fans set out by key and ignores unknown keys', () => {
    const form = makeForm();
    const value = { address: { city: 'Hanoi' }, extra: 1 };
    form.send({ type: 'set', value });
    expect(form.getValue()).toEqual({
      name: 'Ada',
      address: { city: 'Hanoi', geo: { zoom: 1 } },
    });
  });

  it('hydrates fields that do not exist yet, through their updater', () => {
    const form = makeForm();
    form.send({
      type: 'hydrate',
      value: { address: { geo: { zoom: '7' as unknown as number } } },
    });
    expect(form.getValue().address.geo.zoom).toBe(7);

    const zoom = form.child('address').child('geo').child('zoom');
    expect(zoom.getSnapshot().context).toMatchObject({ defaultValue: 7, current: 7 });
  });

  it('resets every child', () => {
    const form = makeForm();
    form.send({ type: 'set', value: { name: 'Grace' } });
    form.send({ type: 'reset' });
    expect(form.getValue().name).toBe('Ada');
  });

  it('ignores set while locked', () => {
    const form = makeForm();
    // A handler that never settles keeps the form locked.
    void form.submit(never);
    form.send({ type: 'set', value: { name: 'Grace' } });
    expect(form.getValue().name).toBe('Ada');
  });

  it('keeps snapshots serialisable', () => {
    const form = createForm(
      object({ a: field({ default: '', validate: () => undefined }) }, { validate: vi.fn() }),
    );
    const { context } = form.getSnapshot();
    expect(JSON.parse(JSON.stringify(context))).toEqual(context);
  });
});

describe('counters', () => {
  const makeNested = () =>
    createForm(
      object({
        group: object({
          a: field({ default: '', validate: (v) => (v === '' ? 'Required' : undefined) }),
          b: field({ default: '' }),
        }),
      }),
    );

  it('flag every ancestor and clear again', async () => {
    const form = makeNested();
    const a = form.child('group').child('a');
    await tick();
    a.send({ type: 'set', value: 'x' });
    a.send({ type: 'set', value: '' });
    expect(form.getFlags()).toMatchObject({ invalid: true, dirty: false });

    a.send({ type: 'set', value: 'y' });
    expect(form.getFlags()).toMatchObject({ invalid: false, dirty: true });
  });

  it('stop at the first parent whose flag does not flip', async () => {
    const form = makeNested();
    const group = form.child('group');
    group.child('a').send({ type: 'blur' });
    group.child('b');
    await tick();
    const listener = vi.fn();
    form.subscribe(listener);

    group.child('b').send({ type: 'blur' });

    expect(group.getSnapshot().context.counts.touched).toBe(2);
    expect(listener).not.toHaveBeenCalled();
  });

  it('counts an external error and a pending edit', async () => {
    const form = makeNested();
    const b = form.child('group').child('b');
    await tick();
    b.send({ type: 'change', value: 'x' });
    expect(form.getFlags().pending).toBe(true);
    b.send({ type: 'blur' });
    b.send({ type: 'setError', error: 'Taken' });
    expect(form.getFlags()).toMatchObject({ pending: false, invalid: true });
  });

  it.each(['updater', 'isEqual'] as const)('counts a throwing %s as invalid', async (name) => {
    const boom = (): never => {
      throw new Error('boom');
    };
    const form = createForm(object({ a: field({ default: '', [name]: boom }) }));
    form.child('a').send({ type: 'set', value: 'x' });
    await tick();
    expect(form.getFlags().invalid).toBe(true);
  });

  it('counts a throwing reaction as invalid', async () => {
    const form = createForm(
      object({
        a: field({ default: '' }),
        b: field({
          default: '',
          dependsOn: ['a'],
          react: (): string => {
            throw new Error('boom');
          },
        }),
      }),
    );
    form.child('b');
    form.child('a').send({ type: 'set', value: 'x' });
    await tick();
    expect(form.getFlags().invalid).toBe(true);
  });

  it('do not update the parent while the child is being created', async () => {
    const form = createForm(
      object({ a: field({ default: '', validate: () => 'No', validateOn: { mount: true } }) }),
    );
    const listener = vi.fn();
    form.subscribe(listener);
    form.child('a');
    expect(listener).not.toHaveBeenCalled();
    await tick();
    expect(form.getFlags().invalid).toBe(true);
  });

  it('validate creates and checks every declared field', () => {
    const form = makeNested();
    form.send({ type: 'validate' });
    expect(form.getFlags().invalid).toBe(true);
  });
});
