import type { Session } from '../../src/session';
import { setField } from '../../src/tools';

export const SECRET = 'sk-live-abcdefgh';

/** Fills the sample form with values that all pass. */
export const fillValid = async (session: Session): Promise<void> => {
  await setField(session, { path: 'name', value: 'Ada Lovelace' });
  await setField(session, { path: 'email', value: 'ada@example.com' });
  await setField(session, { path: 'token', value: SECRET });
};
