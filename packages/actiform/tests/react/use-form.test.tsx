// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { field, object, type FormNode } from '../../src/core/index';
import { useField, useForm } from '../../src/react/index';
import { render, settle } from './helpers/render';

const definition = object({ name: field({ default: 'a' }) });

describe('useForm', () => {
  it('survives the StrictMode double mount and is destroyed on unmount', async () => {
    const forms = new Set<FormNode<typeof definition.shape>>();
    let committed: FormNode<typeof definition.shape> | undefined;
    const Owner = () => {
      const form = useForm(definition);
      committed = form;
      forms.add(form);
      const { value, onChange } = useField(form.child('name'));
      return (
        <button
          onClick={() => {
            onChange('b');
          }}
        >
          {value}
        </button>
      );
    };
    const { container, unmount } = await render(<Owner />, { strict: true });

    expect(committed?.isDestroyed).toBe(false);
    await settle(() => container.querySelector('button')?.click());
    expect(container.textContent).toBe('b');

    await settle(unmount);
    expect(committed?.isDestroyed).toBe(true);
  });
});
