// @vitest-environment jsdom
import { memo } from 'react';
import { describe, expect, it } from 'vitest';

import type { FieldNode } from '../../src/core/index';
import { useField, useNode } from '../../src/react/index';
import { makeForm } from './helpers/form';
import { render, settle } from './helpers/render';

type Form = ReturnType<typeof makeForm>;

const ByPath = ({ form }: { form: Form }) => {
  const node = useNode(form, 'items.2.name');
  const text = useField(node, (state) => (state.isMissing ? 'missing' : state.value));
  return <span>{text}</span>;
};

describe('a field that may not exist', () => {
  it('appears and goes away with row operations and restores', async () => {
    const form = makeForm();
    const items = form.child('items');
    const { container } = await render(<ByPath form={form} />, { strict: true });
    const expectText = async (work: () => unknown, text: string) => {
      await settle(work);
      expect(container.textContent).toBe(text);
    };

    expect(container.textContent).toBe('missing');
    await expectText(() => items.append({ name: 'c' }), 'c');
    await expectText(() => {
      items.remove(items.rows()[0]?.uid ?? '');
    }, 'missing');
    await expectText(() => {
      items.replace([{ name: 'x' }, { name: 'y' }, { name: 'z' }]);
    }, 'z');
    await expectText(() => {
      items.move(0, 2);
    }, 'x');
    await expectText(() => {
      form.send({ type: 'hydrate', value: { items: [{ name: 'only' }] } });
    }, 'missing');
    await expectText(() => {
      form.send({ type: 'hydrate', value: { items: [{}, {}, { name: 'h' }] } });
    }, 'h');
    await expectText(() => {
      form.send({ type: 'reset' });
    }, 'h');
    await expectText(() => {
      form.destroy();
    }, 'missing');
  });

  it('is reported to a memoised component whose row was removed', async () => {
    const form = makeForm();
    const items = form.child('items');
    const node = items.rows()[0]?.node.child('name') as FieldNode<string>;
    const Name = memo(() => {
      const { isMissing, onChange } = useField(node);
      // Ignored once the row is gone.
      return (
        <button
          onClick={() => {
            onChange('z');
          }}
        >
          {String(isMissing)}
        </button>
      );
    });
    const { container } = await render(<Name />);

    await settle(() => {
      items.remove(items.rows()[0]?.uid ?? '');
    });

    expect(container.textContent).toBe('true');
    await settle(() => container.querySelector('button')?.click());
  });

  it('takes no node at all', async () => {
    const Name = () => <span>{String(useField<string>(undefined).isMissing)}</span>;
    const { container } = await render(<Name />);

    expect(container.textContent).toBe('true');
  });
});
