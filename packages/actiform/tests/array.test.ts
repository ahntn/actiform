import { describe, expect, it } from 'vitest';

import { array, createForm, field, object } from '../src/core/index';
import { never } from './helpers/never';
import { tick } from './helpers/tick';

const makeForm = () =>
  createForm(
    object({
      items: array({
        item: object({
          name: field({ default: 'new' }),
          tags: array({ item: field({ default: '' }) }),
        }),
        default: [{ name: 'a' }, { name: 'b' }],
      }),
    }),
  );

const names = (form: ReturnType<typeof makeForm>) => form.getValue().items.map((row) => row.name);
const uids = (form: ReturnType<typeof makeForm>) =>
  form
    .child('items')
    .rows()
    .map((row) => row.uid);

describe('array', () => {
  it('starts from its default rows, with counter uids', () => {
    const form = makeForm();
    expect(names(form)).toEqual(['a', 'b']);
    expect(uids(form)).toEqual(['r1', 'r2']);
  });

  it('inserts, appends and prepends', () => {
    const form = makeForm();
    const items = form.child('items');
    items.append({ name: 'end' });
    items.prepend({ name: 'start' });
    items.insert(2);
    expect(names(form)).toEqual(['start', 'a', 'new', 'b', 'end']);
  });

  it('keeps each row and its state when reordered', () => {
    const form = makeForm();
    const items = form.child('items');
    items.append({ name: 'c' });
    const first = items.child(0);
    first?.child('name').send({ type: 'blur' });

    items.move(0, 2);
    expect(names(form)).toEqual(['b', 'c', 'a']);
    items.swap(0, 2);
    expect(names(form)).toEqual(['a', 'c', 'b']);
    expect(items.child(0)).toBe(first);
    expect(first?.child('name').getSnapshot().value.touch).toBe('touched');
  });

  it('removes a row and subtracts its flags', async () => {
    const form = makeForm();
    const items = form.child('items');
    items.child(0)?.child('name').send({ type: 'setError', error: 'No' });
    await tick();
    expect(items.getFlags().invalid).toBe(true);

    items.remove('r1');
    expect(names(form)).toEqual(['b']);
    expect(items.getFlags()).toMatchObject({ invalid: false, dirty: true });
  });

  it('is dirty after a reorder and clean again when put back', () => {
    const items = makeForm().child('items');
    items.swap(0, 1);
    expect(items.getFlags().dirty).toBe(true);
    items.swap(0, 1);
    expect(items.getFlags().dirty).toBe(false);
  });

  it('sets by index, keeping uids and trimming the tail', () => {
    const form = makeForm();
    const items = form.child('items');
    items.send({ type: 'set', value: [{ name: 'x' }, { name: 'y' }, { name: 'z' }] });
    expect(names(form)).toEqual(['x', 'y', 'z']);
    expect(uids(form)).toEqual(['r1', 'r2', 'r3']);

    items.send({ type: 'set', value: [{ name: 'only' }] });
    expect(uids(form)).toEqual(['r1']);
  });

  it('hydrate makes new rows and a new baseline', () => {
    const form = makeForm();
    const items = form.child('items');
    items.send({ type: 'hydrate', value: [{ name: 'saved' }] });
    expect(uids(form)).toEqual(['r3']);
    expect(items.getFlags().dirty).toBe(false);

    items.append();
    items.send({ type: 'reset' });
    expect(names(form)).toEqual(['saved']);
    expect(items.getFlags().dirty).toBe(false);
  });

  it('replace makes new rows and keeps the baseline', () => {
    const form = makeForm();
    const items = form.child('items');
    items.replace([{ name: 'z' }]);
    expect(uids(form)).toEqual(['r3']);
    expect(items.getFlags().dirty).toBe(true);
    items.send({ type: 'reset' });
    expect(names(form)).toEqual(['a', 'b']);
  });

  it('ignores operations while locked', () => {
    const form = makeForm();
    // A handler that never settles keeps the form locked.
    void form.submit(never);
    const items = form.child('items');
    expect(items.append()).toBeUndefined();
    items.remove('r1');
    items.swap(0, 1);
    items.replace([]);
    expect(names(form)).toEqual(['a', 'b']);
  });

  it('nests to any depth', () => {
    const form = makeForm();
    form.child('items').child(0)?.child('tags').append('red');
    expect(form.getValue().items[0]?.tags).toEqual(['red']);
  });

  it('stops row actors on destroy', () => {
    const form = makeForm();
    const name = form.child('items').child(0)?.child('name');
    form.destroy();
    expect(name?.getSnapshot().status).toBe('stopped');
  });
});
