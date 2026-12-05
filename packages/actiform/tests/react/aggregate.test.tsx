// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { useNodeState, useSubmission, useSummary, useValue } from '../../src/react/index';
import { makeForm } from './helpers/form';
import { render, settle } from './helpers/render';

describe('object, array and form hooks', () => {
  it('follow flags and composed values, restores included', async () => {
    const form = makeForm();
    let seen: unknown;
    const View = () => {
      const value = useValue(form, (all) => all?.title);
      const dirty = useNodeState(form.child('items'), (state) => state.isDirty);
      const isValid = useSummary(form, (summary) => summary.isValid);
      seen = { value, dirty, isValid };
      return null;
    };
    await render(<View />, { strict: true });

    await settle(() => {
      form.child('title').send({ type: 'hydrate', value: 'saved' });
    });
    expect(seen).toEqual({ value: 'saved', dirty: false, isValid: true });

    await settle(() => form.child('items').append());
    await settle(() => {
      form.child('title').send({ type: 'set', value: '' });
    });
    expect(seen).toEqual({ value: 'saved', dirty: true, isValid: false });
  });

  it('follow the submit lifecycle', async () => {
    const form = makeForm();
    const statuses: string[] = [];
    const View = () => {
      statuses.push(useSubmission(form).status);
      return null;
    };
    await render(<View />);

    await settle(() => void form.submit(() => undefined));

    // The title is required and empty, so the submit stops at the gate.
    expect(statuses).toEqual(['idle', 'validating', 'idle']);
  });
});
