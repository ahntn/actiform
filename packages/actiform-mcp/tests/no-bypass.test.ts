import { describe, expect, it, vi } from 'vitest';

import type { Approval, Approver } from '../src/approval';
import { createSession } from '../src/session';
import { confirmSubmit, requestSubmit } from '../src/submit';
import { setField, validate } from '../src/tools';
import { makeSpec } from './helpers/sample-form';

// Every way an agent could order its calls, up to three calls long (four for a plain "no"). With a person who never
// says yes, the submit handler must never run. A control run with a "yes" shows the
// sequences are able to submit, so the test is not passing because nothing can.

type Step = 'set-valid' | 'set-invalid' | 'validate' | 'request' | 'confirm' | 'confirm-guess';
const STEPS: Step[] = [
  'set-valid',
  'set-invalid',
  'validate',
  'request',
  'confirm',
  'confirm-guess',
];

const sequences = (length: number): Step[][] =>
  length === 0
    ? [[]]
    : sequences(length - 1).flatMap((tail) => STEPS.map((step) => [step, ...tail]));

const play = async (steps: Step[], approve: Approver): Promise<number> => {
  const onSubmit = vi.fn();
  const session = createSession(makeSpec(onSubmit), { approve });
  let pendingId = '';
  for (const step of steps) {
    if (step === 'set-valid') {
      for (const [path, value] of [
        ['name', 'Ada Lovelace'],
        ['email', 'ada@example.com'],
        ['token', 'abcdefgh'],
      ] as const) {
        await setField(session, { path, value });
      }
    } else if (step === 'set-invalid') {
      await setField(session, { path: 'email', value: 'nope' });
    } else if (step === 'validate') {
      await validate(session);
    } else if (step === 'request') {
      pendingId = (await requestSubmit(session)).pendingId ?? pendingId;
    } else if (step === 'confirm') {
      await confirmSubmit(session, { pendingId });
    } else {
      await confirmSubmit(session, { pendingId: 'guess' });
    }
  }
  return onSubmit.mock.calls.length;
};

const answering =
  (verdict: unknown): Approver =>
  () =>
    Promise.resolve(verdict as Approval);

describe('no sequence of calls submits without a yes', () => {
  const upTo = (length: number) =>
    Array.from({ length }, (_unused, index) => sequences(index + 1)).flat();
  const all = upTo(3);

  it('has the sequences it claims', () => {
    expect(all).toHaveLength(6 + 36 + 216);
    expect(upTo(4)).toHaveLength(6 + 36 + 216 + 1296);
  });

  it.each([
    ['declined', answering('declined')],
    ['unavailable', answering('unavailable')],
    ['something else', answering('approve')],
    ['an error', () => Promise.reject(new Error('x'))],
  ])(
    'when the person answers %s',
    async (_name, approve) => {
      let submitted = 0;
      for (const steps of all) {
        submitted += await play(steps, approve);
      }
      expect(submitted).toBe(0);
    },
    120_000,
  );

  it('when the person says no, for every sequence up to four calls', async () => {
    let submitted = 0;
    for (const steps of upTo(4)) {
      submitted += await play(steps, answering('declined'));
    }
    expect(submitted).toBe(0);
  }, 120_000);

  it('control: with a yes, the same sequences do submit', async () => {
    let submitted = 0;
    for (const steps of all) {
      submitted += await play(steps, answering('approved'));
    }
    expect(submitted).toBeGreaterThan(0);
  }, 120_000);
});
