import { getConstraints, getValidation, getValue } from './field-view';
import type { DescribeFormResult, GetStateResult } from './schemas';
import type { Session } from './session';

const getSubmit = ({ spec }: Session) => {
  const { status, attempts } = spec.form.submission.getSnapshot();
  return { status, attempts };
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
  const submission = session.spec.form.submission.getSnapshot();
  const rootErrors = Object.values(session.spec.form.getSnapshot().context.errors);
  const formErrors = [...rootErrors, submission.error].filter(
    (error): error is string => typeof error === 'string',
  );
  return {
    values: Object.fromEntries(views.map(({ entry }) => [entry.path, getValue(entry)])),
    errors: views
      .filter(({ validation }) => validation.errors.length > 0)
      .map(({ entry, validation }) => ({ path: entry.path, messages: validation.errors })),
    formErrors: [...new Set(formErrors)],
    dirty: session.fields.some(({ node }) => node.getFlags().dirty),
    submit: getSubmit(session),
  };
};
