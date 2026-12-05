import { SubmitError } from 'actiform';

import { wait } from '../shared/fake-server';

export const LOCKED_EMAIL = 'locked@example.test';
const DELAY_MS = 200;

export const signIn = async (
  values: { email: string },
  context: { signal: AbortSignal },
): Promise<void> => {
  await wait(DELAY_MS, context.signal);
  if (values.email === LOCKED_EMAIL) {
    // Thrown field errors land on the field with that path.
    throw new SubmitError({
      fields: { email: 'This account is locked.' },
      form: 'Sign-in failed.',
    });
  }
};
