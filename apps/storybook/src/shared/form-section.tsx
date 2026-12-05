import type { FormNode, ObjectNode, Shape } from 'actiform';
import { useNodeState, useSubmission } from 'actiform/react';
import type { ReactNode } from 'react';

type FormSectionProps<TShape extends Shape> = {
  node: ObjectNode<TShape>;
  form: FormNode;
  title: string;
  children: ReactNode;
};

/** A group for one object. Re-renders when its flags flip, not on each keystroke. */
export const FormSection = <TShape extends Shape>(props: FormSectionProps<TShape>) => {
  const { node, form, title, children } = props;
  const isInvalid = useNodeState(node, (state) => state.isInvalid);
  const hasAttempted = useSubmission(form, (submission) => submission.attempts > 0);
  return (
    <fieldset className="af-section">
      <legend>
        {title}
        {hasAttempted && isInvalid ? ' (needs attention)' : ''}
      </legend>
      {children}
    </fieldset>
  );
};
