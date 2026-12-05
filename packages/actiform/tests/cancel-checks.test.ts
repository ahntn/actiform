import { describe, expect, it } from 'vitest';

import { createField } from '../src/core/index';
import { tick } from './helpers/tick';

describe('cancel on a field', () => {
  it('aborts the running check and leaves the value unchecked', async () => {
    let signal: AbortSignal | undefined;
    const field = createField({
      default: 'a',
      validateAsync: (_value, context) => {
        signal = context.signal;
        return new Promise<undefined>(() => undefined);
      },
    });
    field.send({ type: 'set', value: 'b' });
    await tick();
    field.send({ type: 'cancel' });

    const { context, value } = field.getSnapshot();
    expect(signal?.aborted).toBe(true);
    expect(value.validity).toBe('settled');
    expect(context).toMatchObject({ current: 'a', isPending: true, isValidated: false });
  });
});
