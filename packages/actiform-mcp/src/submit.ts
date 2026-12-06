import type { ApprovalRequest } from './approval';
import { digestOf } from './digest';
import { getValue } from './field-view';
import { REDACTED } from './redact';
import type { ConfirmSubmitResult, RequestSubmitResult } from './schemas';
import type { Pending, Session } from './session';
import { validate } from './tools';

const MAX_SHOWN = 200;

// A value as a person reads it: quoted text makes spaces and empty strings visible.
const toLine = (value: unknown): string => {
  const text =
    typeof value === 'string' && value !== REDACTED ? JSON.stringify(value) : String(value);
  return text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN)}…` : text;
};

const getSummary = (session: Session) =>
  session.fields.map((entry) => ({
    path: entry.path,
    label: entry.meta.label,
    value: getValue(entry),
  }));

const isSubmitting = ({ spec }: Session): boolean => {
  const { status } = spec.form.submission.getSnapshot();
  return status === 'validating' || status === 'submitting';
};

const done = (
  status: ConfirmSubmitResult['status'],
  detail: string,
  problems?: ConfirmSubmitResult['problems'],
): ConfirmSubmitResult => ({ status, detail, ...(problems && { problems }) });

/**
 * Records a pending submission. Nothing is sent: the form is validated, its values are
 * fingerprinted, and the agent gets an id it can later ask a person to approve.
 */
export const requestSubmit = async (session: Session): Promise<RequestSubmitResult> => {
  session.state.pending = null;
  if (isSubmitting(session)) {
    return {
      ok: false,
      problems: [{ path: '', message: 'The form is already being submitted.' }],
      next: 'Wait, then call get_state.',
    };
  }
  const checked = await validate(session);
  if (!checked.valid) {
    return {
      ok: false,
      problems: checked.problems,
      next: 'Not submitted, and nothing is pending. Fix the problems with set_field, or tell the person about any you cannot fix, then call request_submit again.',
    };
  }
  const pending: Pending = {
    id: session.newId(),
    digest: digestOf(session.spec.form.getValue()),
    expiresAt: session.now() + session.ttlMs,
    approving: false,
  };
  session.state.pending = pending;
  return {
    ok: true,
    pendingId: pending.id,
    summary: getSummary(session),
    expiresAt: new Date(pending.expiresAt).toISOString(),
    next: 'NOT submitted yet. Tell the person what you are about to submit, then call confirm_submit with this pendingId. The person is asked to approve; only their approval submits the form.',
  };
};

const toApprovalRequest = (session: Session): ApprovalRequest => ({
  title: session.spec.title,
  lines: getSummary(session).map(({ label, value }) => ({ label, value: toLine(value) })),
});

/**
 * Asks a person, and submits only on their approval. The agent's input is an id and
 * nothing else: no argument, and no earlier call, can stand in for the person's answer.
 */
export const confirmSubmit = async (
  session: Session,
  input: { pendingId: string },
): Promise<ConfirmSubmitResult> => {
  const { state, spec } = session;
  const pending = state.pending;
  if (pending?.id !== input.pendingId) {
    return done(
      'no-pending',
      'There is no such pending submission. Call request_submit to create one.',
    );
  }
  if (session.now() >= pending.expiresAt) {
    state.pending = null;
    return done('expired', 'The request ran out of time. Call request_submit again.');
  }
  if (pending.approving) {
    return done('awaiting-human', 'The person has already been asked. Wait for their answer.');
  }
  if (digestOf(spec.form.getValue()) !== pending.digest) {
    state.pending = null;
    return done('stale', 'The form changed after the request. Call request_submit again.');
  }

  pending.approving = true;
  let verdict: string;
  try {
    verdict = await session.approve(toApprovalRequest(session));
  } catch {
    verdict = 'unavailable';
  }
  pending.approving = false;

  // The form may have been edited, or a newer request made, while the person decided.
  if (state.pending !== pending || digestOf(spec.form.getValue()) !== pending.digest) {
    state.pending = null;
    return done('stale', 'The form changed while the person was deciding. Nothing was submitted.');
  }
  if (verdict === 'declined') {
    state.pending = null;
    return done(
      'declined',
      'The person did not approve. Nothing was submitted. Ask them what to change.',
    );
  }
  if (verdict !== 'approved') {
    return done(
      'no-approval-channel',
      'This client cannot ask the person to approve, so nothing was submitted. Tell the person the form is filled in and needs to be approved some other way. Do not try again.',
    );
  }
  if (session.now() >= pending.expiresAt) {
    state.pending = null;
    return done('expired', 'The approval came too late. Nothing was submitted.');
  }

  // Single use: gone before the handler runs, so a second call cannot send it twice.
  state.pending = null;
  const guard = { changed: false };
  const result = await spec.form.submit((values, context) => {
    // What the form hands over must be what the person saw.
    if (digestOf(values) !== pending.digest) {
      guard.changed = true;
      throw new Error('The form changed after approval.');
    }
    return spec.onSubmit(values, context);
  });

  if (result === 'success') {
    return done('submitted', 'The person approved and the form was submitted.');
  }
  if (guard.changed) {
    return done('stale', 'The form changed after approval. Nothing was submitted.');
  }
  if (result === 'invalid') {
    const checked = await validate(session);
    return done('invalid', 'The form was not valid, so nothing was submitted.', checked.problems);
  }
  // The handler's own message is not passed on: it may quote values or internals.
  return done('failed', 'The form could not be submitted. Tell the person; do not retry.');
};
