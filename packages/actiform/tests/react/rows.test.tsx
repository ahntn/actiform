// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { array, createForm, field, object } from '../../src/core/index';
import { useField, useRows, useValue } from '../../src/react/index';
import { makeForm } from './helpers/form';
import { render, settle } from './helpers/render';

describe('useRows', () => {
  it('returns the same list until the rows change', async () => {
    const form = makeForm();
    const items = form.child('items');
    const lists: unknown[] = [];
    const List = () => {
      lists.push(useRows(items));
      return null;
    };
    await render(<List />);

    await settle(() => {
      items.rows()[0]?.node.child('name').send({ type: 'set', value: 'changed' });
    });
    expect(lists).toHaveLength(1);

    await settle(() => {
      items.swap(0, 1);
    });
    expect(lists).toHaveLength(2);
  });

  it('creates rows during render without updating another component mid-render', async () => {
    const form = createForm(
      object({
        count: field({ default: 0 }),
        items: array({
          item: object({
            name: field({
              default: '',
              validateOn: { mount: true },
              validate: (value) => (value === '' ? 'Required' : undefined),
              dependsOn: ['count'],
            }),
          }),
          default: [{}],
        }),
      }),
    );
    const items = form.child('items');
    // Listens to the parents the new nodes report to.
    const Watcher = () => <i>{String(useValue(items, (value) => value?.length))}</i>;
    const Row = ({ node }: { node: ReturnType<typeof items.rows>[number]['node'] }) => (
      <b>{useField(node.child('name')).error}</b>
    );
    const List = () => (
      <>
        {useRows(items).map((row) => (
          <Row key={row.uid} node={row.node} />
        ))}
      </>
    );
    const { container } = await render(
      <>
        <Watcher />
        <List />
      </>,
      { strict: true },
    );
    await settle(() => items.append());

    expect(container.querySelectorAll('b')).toHaveLength(2);
    expect(container.textContent).toBe('2RequiredRequired');
  });
});
