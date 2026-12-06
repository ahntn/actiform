import { getConstraints, getRawValue, getValidation, getValue } from './field-view';
import { checkOptions, checkValue, ToolInputError } from './input';
import type { DescribeFormResult, GetStateResult, SetFieldResult, ValidateResult } from './schemas';
import type { Session } from './session';
import { settle } from './settle';

const getSubmit = ({ spec }: Session) => {
  const { status, attempts } = spec.form.submission.getSnapshot();
  return { status, attempts };
};

const getPending = ({ state }: Session) =>
  state.pending
    ? { id: state.pending.id, expiresAt: new Date(state.pending.expiresAt).toISOString() }
    : null;

const getFormErrors = ({ spec }: Session): string[] => {
  const rootErrors = Object.values(spec.form.getSnapshot().context.errors);
  const { error } = spec.form.submission.getSnapshot();
  const errors = [...rootErrors, error].filter((e): e is string => typeof e === 'string');
  return [...new Set(errors)];
};

export const describeForm = (session: Session): DescribeFormResult => ({
  title: session.spec.title,
  ...(session.spec.description !== undefined && { description: session.spec.description }),
  fields: session.fields.map((entry) => {
    const { path, meta } = entry;
    const constraints = getConstraints(entry);
    return {
      path,
      label: meta.label,
      ...(meta.description !== undefined && { description: meta.description }),
      type: meta.type,
      required: meta.required === true,
      ...(meta.options !== undefined && { options: [...meta.options] }),
      ...(constraints && { constraints }),
      sensitive: meta.sensitive === true,
      value: getValue(entry),
      validation: getValidation(entry),
    };
  }),
  submit: getSubmit(session),
});

export const getState = (session: Session): GetStateResult => {
  const views = session.fields.map((entry) => ({
    entry,
    validation: getValidation(entry),
  }));
  return {
    values: Object.fromEntries(views.map(({ entry }) => [entry.path, getValue(entry)])),
    errors: views
      .filter(({ validation }) => validation.errors.length > 0)
      .map(({ entry, validation }) => ({ path: entry.path, messages: validation.errors })),
    formErrors: getFormErrors(session),
    dirty: session.fields.some(({ node }) => node.getFlags().dirty),
    submit: { ...getSubmit(session), pending: getPending(session) },
  };
};

const isLocked = ({ spec }: Session): boolean => {
  const { status } = spec.form.submission.getSnapshot();
  return status === 'validating' || status === 'submitting';
};

export const setField = async (
  session: Session,
  input: { path: string; value: unknown },
): Promise<SetFieldResult> => {
  // The same answer for a path that is hidden and one that does not exist.
  const entry = session.find(input.path);
  if (!entry) {
    throw new ToolInputError('There is no such field. Use a path from describe_form.');
  }
  const value = checkValue(entry.meta, input.value);
  const base = { path: entry.path, changedDependents: [] };

  const notAllowed = checkOptions(entry.meta, value);
  if (notAllowed !== null) {
    // Not sent to the engine, which knows nothing about the list of options.
    return {
      ...base,
      accepted: false,
      value: getValue(entry),
      validation: { status: 'invalid', errors: [notAllowed] },
    };
  }
  if (isLocked(session)) {
    return {
      ...base,
      accepted: false,
      value: getValue(entry),
      validation: getValidation(entry),
      notice: 'The form is locked while it is being submitted. Nothing was changed.',
    };
  }

  const before = session.fields.map((other) => getRawValue(other));
  // Any edit voids a pending submission: the person approved other values.
  session.state.pending = null;
  entry.node.send({ type: 'set', value });
  const finished = await settle(session.spec.form, session.settleTimeoutMs);

  const validation = getValidation(entry);
  return {
    path: entry.path,
    accepted: finished && validation.status === 'valid',
    value: getValue(entry),
    validation,
    changedDependents: session.fields.flatMap((other, index) =>
      other !== entry && !Object.is(before[index], getRawValue(other))
        ? [{ path: other.path, value: getValue(other) }]
        : [],
    ),
    ...(!finished && {
      notice: 'The check did not finish in time. Call validate or get_state for the result.',
    }),
  };
};

export const validate = async (session: Session): Promise<ValidateResult> => {
  for (const { node } of session.fields) {
    node.send({ type: 'validate' });
  }
  session.spec.form.send({ type: 'validate' });
  const finished = await settle(session.spec.form, session.settleTimeoutMs);

  const problems: ValidateResult['problems'] = [];
  for (const entry of session.fields) {
    const { status, errors } = getValidation(entry);
    problems.push(...errors.map((message) => ({ path: entry.path, message })));
    if (status === 'checking') {
      problems.push({ path: entry.path, message: 'Still being checked. Call validate again.' });
    }
  }
  const formErrors = getFormErrors(session);
  problems.push(...formErrors.map((message) => ({ path: '', message })));
  if (problems.length === 0 && (!finished || session.spec.form.getFlags().invalid)) {
    // Something the agent cannot set is wrong or unfinished. Say so rather than "valid".
    problems.push({
      path: '',
      message: 'Part of the form you cannot set is invalid or still being checked. Ask the person.',
    });
  }
  return { valid: problems.length === 0, problems };
};
