import { describe, expect, it, vi } from 'vitest';

import { array, createForm, field, getField, object } from '../src/core/index';
import { tick } from './helpers/tick';

const makeOrder = (react = (values: [number, number]) => values[0] * values[1]) =>
  createForm(
    object({
      items: array({
        item: object({
          qty: field({ default: 1 }),
          price: field({ default: 0 }),
          total: field({
            default: 0,
            dependsOn: ({ path }) => [path<number>('qty'), path<number>('price')],
            react,
          }),
        }),
        default: [{}, {}],
      }),
      sum: field({
        default: 0,
        dependsOn: ['items'],
        react: (values) =>
          (values[0] as { total: number }[]).reduce((all, row) => all + row.total, 0),
      }),
    }),
  );

describe('dependencies', () => {
  it('react to siblings, batching changes of one tick into one run', async () => {
    const react = vi.fn((values: [number, number]) => values[0] * values[1]);
    const form = makeOrder(react);
    const row = form.child('items').child(0);
    row?.child('total');
    row?.child('qty').send({ type: 'set', value: 3 });
    row?.child('price').send({ type: 'set', value: 5 });
    await tick();

    expect(react).toHaveBeenCalledTimes(1);
    expect(row?.child('total').getValue()).toBe(15);
  });

  it('keep each row to itself', async () => {
    const form = makeOrder();
    const [first, second] = form.child('items').rows();
    first?.node.child('total');
    second?.node.child('total');
    second?.node.child('price').send({ type: 'set', value: 2 });
    await tick();
    expect(form.getValue().items.map((row) => row.total)).toEqual([0, 2]);
  });

  it('follow a chain into an aggregate dependency, including row removal', async () => {
    const form = makeOrder();
    form.child('sum');
    const row = form.child('items').child(0);
    row?.child('total');
    row?.child('price').send({ type: 'set', value: 4 });
    await tick();
    expect(form.child('sum').getValue()).toBe(4);

    form.child('items').remove('r1');
    await tick();
    expect(form.child('sum').getValue()).toBe(0);
  });

  it('do not react to reset or hydrate', async () => {
    const react = vi.fn((values: [number, number]) => values[0] * values[1]);
    const form = makeOrder(react);
    form.child('items').child(0)?.child('total');
    form.send({ type: 'hydrate', value: { items: [{ qty: 2, price: 3, total: 99 }] } });
    form.child('items').child(0)?.child('total');
    await tick();
    form.send({ type: 'reset' });
    await tick();

    expect(react).not.toHaveBeenCalled();
    expect(form.getValue().items[0]?.total).toBe(99);
  });

  it('only see current values', async () => {
    const validate = vi.fn(() => undefined);
    const form = createForm(
      object({
        a: field({ default: '', validate: (v) => (v === 'bad' ? 'No' : undefined) }),
        b: field({ default: '', dependsOn: ['a'], validate }),
      }),
    );
    form.child('b').send({ type: 'validate' });
    form.child('a').send({ type: 'set', value: 'bad' });
    await tick();
    expect(validate).toHaveBeenCalledTimes(1);

    form.child('a').send({ type: 'set', value: 'good' });
    await tick();
    expect(validate).toHaveBeenLastCalledWith('', { defaultValue: '', dependencies: ['good'] });
  });

  it('are available to the mount validation, and create their targets', () => {
    const validate = vi.fn(() => undefined);
    const form = createForm(
      object({
        a: field({ default: 'x' }),
        b: field({ default: '', dependsOn: ['a'], validate, validateOn: { mount: true } }),
      }),
    );
    form.child('b');
    expect(validate).toHaveBeenCalledWith('', { defaultValue: '', dependencies: ['x'] });
  });

  const makeIndexed = () =>
    createForm(
      object({
        list: array({ item: field({ default: 'a' }) }),
        first: field({
          default: '',
          dependsOn: ['list.0'],
          react: (values) => String(values[0]),
        }),
      }),
    );

  it('link when a missing row appears, and do not move after it is removed', async () => {
    const form = makeIndexed();
    form.child('first');
    form.child('list').append('one');
    await tick();
    expect(form.child('first').getValue()).toBe('one');

    form.child('list').append('two');
    form.child('list').remove('r1');
    await tick();
    getField(form, 'list.0')?.send({ type: 'set', value: 'changed' });
    await tick();
    expect(form.child('first').getValue()).toBe('one');
  });

  it.each(['reset', 'hydrate'] as const)('reconnect a row index after %s', async (type) => {
    const form = makeIndexed();
    form.child('list').append('one');
    form.child('first');
    await tick();
    const command = type === 'reset' ? { type } : { type, value: { list: ['saved'] } };
    // The default list is empty, so a reset leaves the link waiting for a row.
    form.send(command);
    await tick();
    if (type === 'reset') {
      form.child('list').append('again');
    } else {
      form.child('list').child(0)?.send({ type: 'set', value: 'edited' });
    }
    await tick();
    expect(form.child('first').getValue()).toBe(type === 'reset' ? 'again' : 'edited');
  });

  it('reconnect a removed row index only when its array is restored', async () => {
    const form = createForm(
      object({
        list: array({ item: field({ default: 'a' }), default: ['a', 'b'] }),
        other: array({ item: field({ default: '' }) }),
        first: field({
          default: '',
          dependsOn: ['list.0'],
          react: (values) => String(values[0]),
        }),
      }),
    );
    form.child('first');
    form.child('list').remove('r1');
    form.child('other').send({ type: 'reset' });
    getField(form, 'list.0')?.send({ type: 'set', value: 'shifted' });
    await tick();
    expect(form.child('first').getValue()).toBe('');

    form.child('list').send({ type: 'reset' });
    getField(form, 'list.0')?.send({ type: 'set', value: 'restored' });
    await tick();
    expect(form.child('first').getValue()).toBe('restored');
  });

  it('allow a row to depend on the row before it', () => {
    const form = createForm(
      object({
        rows: array({
          item: object({
            n: field({ default: 1 }),
            running: field({ default: 0, dependsOn: ['rows.0.n'] }),
          }),
          default: [{}, {}],
        }),
      }),
    );
    expect(() => form.child('rows').child(1)?.child('running')).not.toThrow();
  });

  it('reject a loop that only the real rows show', () => {
    const form = createForm(
      object({
        list: array({ item: field({ default: 0, dependsOn: ['mirror'] }), default: [0] }),
        mirror: field({ default: 0, dependsOn: ['list.0'] }),
      }),
    );
    expect(() => form.child('mirror')).toThrow('loop');
    // A second try must not hand back a half-wired field.
    expect(() => form.child('mirror')).toThrow('loop');
  });
});
