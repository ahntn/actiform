import { describe, expect, it, vi } from 'vitest';

import { array, createForm, field, object } from '../src/core/index';
import { tick } from './helpers/tick';

const same = (value: { a: string; b: string }) => (value.a === value.b ? undefined : 'Differ');

describe('aggregate validator', () => {
  it('checks the composed value once for several commits in one tick', async () => {
    const validate = vi.fn(same);
    const form = createForm(
      object({ a: field({ default: '' }), b: field({ default: '' }) }, { validate }),
    );
    form.send({ type: 'set', value: { a: 'x', b: 'y' } });
    await tick();

    expect(validate).toHaveBeenCalledTimes(1);
    expect(form.getSnapshot().context.errors.sync).toBe('Differ');
    expect(form.getFlags().invalid).toBe(true);
  });

  it('hears commits from deep below, past parents whose flags do not flip', async () => {
    const validate = vi.fn(() => undefined);
    const form = createForm(
      object({ outer: object({ inner: object({ a: field({ default: '' }) }) }) }, { validate }),
    );
    const a = form.child('outer').child('inner').child('a');
    a.send({ type: 'set', value: '1' });
    await tick();
    a.send({ type: 'set', value: '2' });
    await tick();
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('waits until no child is checking', async () => {
    let finish: (error: undefined) => void = () => undefined;
    const validate = vi.fn(() => undefined);
    const form = createForm(
      object(
        {
          a: field({
            default: '',
            validateAsync: () => new Promise<undefined>((resolve) => (finish = resolve)),
          }),
          b: field({ default: '' }),
        },
        { validate },
      ),
    );
    form.child('a').send({ type: 'set', value: 'x' });
    await tick();
    form.child('b').send({ type: 'set', value: 'y' });
    await tick();
    expect(validate).not.toHaveBeenCalled();
    expect(form.getFlags().checking).toBe(true);

    finish(undefined);
    await tick();
    expect(validate).toHaveBeenCalledTimes(1);
    expect(form.getFlags().checking).toBe(false);
  });

  it('aborts an older async run when a newer commit arrives', async () => {
    const runs: { signal: AbortSignal; finish: (error: string) => void }[] = [];
    const form = createForm(
      object(
        { a: field({ default: '' }) },
        {
          validateAsync: (_value, context) =>
            new Promise<string>((finish) => runs.push({ signal: context.signal, finish })),
        },
      ),
    );
    form.child('a').send({ type: 'set', value: '1' });
    await tick();
    form.child('a').send({ type: 'set', value: '2' });
    await tick();
    expect(runs.map((run) => run.signal.aborted)).toEqual([true, false]);

    runs[1]?.finish('newer');
    runs[0]?.finish('older');
    await tick();
    expect(form.getSnapshot().context.errors.async).toBe('newer');
  });

  it('reports a throwing validator', async () => {
    const form = createForm(
      object(
        { a: field({ default: '' }) },
        {
          validate: () => {
            throw new Error('boom');
          },
        },
      ),
    );
    form.send({ type: 'validate' });
    await tick();
    expect(form.getSnapshot().context.errors.sync).toBe('boom');
  });

  it('runs on row operations, and not on reset', async () => {
    const validate = vi.fn((rows: string[]) => (rows.length === 0 ? 'Add a row' : undefined));
    const form = createForm(
      object({ list: array({ item: field({ default: '' }), default: ['a'], validate }) }),
    );
    const list = form.child('list');
    list.remove('r1');
    await tick();
    expect(list.getSnapshot().context.errors.sync).toBe('Add a row');

    list.send({ type: 'reset' });
    await tick();
    expect(list.getSnapshot().context.errors.sync).toBeUndefined();
    expect(validate).toHaveBeenCalledTimes(1);
  });
});
