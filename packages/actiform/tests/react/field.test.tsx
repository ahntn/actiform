// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import type { FieldNode } from '../../src/core/index';
import { useField, type FieldBinding } from '../../src/react/index';
import { makeForm } from './helpers/form';
import { render, settle } from './helpers/render';

describe('useField', () => {
  it('shows the in-flight value and validates on blur', async () => {
    const form = makeForm();
    let binding: FieldBinding<string> | undefined;
    const Title = () => {
      binding = useField(form.child('title'));
      return null;
    };
    await render(<Title />, { strict: true });

    await settle(() => binding?.onChange('hello'));
    expect(binding).toMatchObject({ value: 'hello', current: '', isPending: true });

    await settle(() => binding?.onBlur());
    expect(binding).toMatchObject({ current: 'hello', isTouched: true, error: undefined });

    await settle(() => binding?.setValue(''));
    expect(binding).toMatchObject({ error: 'Required', isInvalid: true, current: 'hello' });
  });

  it('keeps its actions for one node', async () => {
    const form = makeForm();
    const seen = new Set<unknown>();
    const Title = () => {
      seen.add(useField(form.child('title')).onChange);
      return null;
    };
    await render(<Title />);
    await settle(() => {
      form.child('title').send({ type: 'change', value: 'x' });
    });

    expect(seen.size).toBe(1);
  });

  it('does not re-render while a selection stays equal, even a new object', async () => {
    const form = makeForm();
    const node: FieldNode<string> = form.child('title');
    let renders = 0;
    const Title = () => {
      renders += 1;
      // A new object on every call.
      useField(node, (state) => ({ invalid: state.isInvalid }));
      return null;
    };
    await render(<Title />);

    await settle(() => {
      node.send({ type: 'change', value: 'a' });
      node.send({ type: 'change', value: 'ab' });
    });
    expect(renders).toBe(1);

    await settle(() => {
      node.send({ type: 'set', value: '' });
    });
    expect(renders).toBe(2);
  });

  it('takes a custom comparison for nested selections', async () => {
    const form = makeForm();
    let renders = 0;
    const Title = () => {
      renders += 1;
      useField(
        form.child('title'),
        (state) => ({ nested: { error: state.error } }),
        (a, b) => a.nested.error === b.nested.error,
      );
      return null;
    };
    await render(<Title />);
    await settle(() => {
      form.child('title').send({ type: 'change', value: 'a' });
    });

    expect(renders).toBe(1);
  });
});
