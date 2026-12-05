// @vitest-environment jsdom
import { memo } from 'react';
import { describe, expect, it } from 'vitest';

import type { FieldNode } from '../../src/core/index';
import { useField, useRows, useSubmission } from '../../src/react/index';
import { makeForm } from './helpers/form';
import { render, settle } from './helpers/render';

const setup = async () => {
  const form = makeForm([{ name: 'a' }, { name: 'b' }, { name: 'c' }]);
  const counts = new Map<string, number>();
  const count = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);

  const Input = memo(({ id, node }: { id: string; node: FieldNode<string> }) => {
    count(id);
    return <span>{useField(node).value}</span>;
  });
  const List = () => {
    count('list');
    return useRows(form.child('items')).map((row) => (
      <Input key={row.uid} id={row.uid} node={row.node.child('name')} />
    ));
  };
  const Lock = () => {
    count('lock');
    const locked = useSubmission(
      form,
      ({ status }) => status === 'validating' || status === 'submitting',
    );
    return <fieldset disabled={locked} />;
  };
  await render(
    <>
      <Input id="title" node={form.child('title')} />
      <Input id="other" node={form.child('other')} />
      <List />
      <Lock />
    </>,
  );
  const since = async (work: () => unknown) => {
    counts.clear();
    await settle(work);
    return Object.fromEntries(counts);
  };
  return { form, since };
};

describe('render counts', () => {
  it('re-render only the field that was typed in', async () => {
    const { form, since } = await setup();

    expect(
      await since(() => {
        form.child('title').send({ type: 'change', value: 'x' });
      }),
    ).toEqual({ title: 1 });
    expect(
      await since(() => {
        form.child('items').child(1)?.child('name').send({ type: 'change', value: 'y' });
      }),
    ).toEqual({ r2: 1 });
  });

  it('re-render the list, but no unmoved row, on a row operation', async () => {
    const { form, since } = await setup();
    const items = form.child('items');

    expect(await since(() => items.append({ name: 'd' }))).toEqual({ list: 1, r4: 1 });
    expect(
      await since(() => {
        items.move(0, 2);
      }),
    ).toEqual({ list: 1 });
    expect(
      await since(() => {
        items.remove('r2');
      }),
    ).toEqual({ list: 1 });
  });

  it('re-render no field when the form locks and unlocks', async () => {
    const { form, since } = await setup();
    await settle(() => {
      form.child('title').send({ type: 'set', value: 'ok' });
    });
    // Submit once so every field has been validated before counting.
    await settle(() => void form.submit(() => undefined));

    let finish: () => void = () => undefined;
    const counts = await since(
      () => void form.submit(() => new Promise<void>((r) => (finish = r))),
    );
    expect(counts).toEqual({ lock: 1 });
    expect(
      await since(() => {
        finish();
      }),
    ).toEqual({ lock: 1 });
  });
});
