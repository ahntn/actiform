import type { FormNode, ObjectDef, Shape, SubmitHandler, ValueOf } from 'actiform';
import { useNodeState, useSubmission } from 'actiform/react';
import { useRef, useState, type ReactNode } from 'react';

import type { FocusRegistry } from './focus-registry';
import { statusMessage } from './status-message';
import { useSubmitFocus } from './use-submit-focus';

type FormShellProps<TShape extends Shape> = {
  form: FormNode<TShape>;
  registry: FocusRegistry;
  label: string;
  submitLabel: string;
  successMessage: string;
  onSubmit: SubmitHandler<ValueOf<ObjectDef<TShape>>>;
  isCancellable?: boolean;
  children: ReactNode;
};

/** The lock, the submit button, the form-level error, announcements and focus. */
export const FormShell = <TShape extends Shape>(props: FormShellProps<TShape>) => {
  const { form, registry, label, submitLabel, successMessage, onSubmit } = props;
  const { isCancellable = false, children } = props;
  const submission = useSubmission(form);
  const ownError = useNodeState(form, (state) => state.error);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [wasCancelled, setWasCancelled] = useState(false);
  const rememberFocus = useSubmitFocus({ form, submission, registry, errorRef, submitRef });

  const isLocked = submission.status === 'validating' || submission.status === 'submitting';
  const formError = submission.error ?? (submission.attempts > 0 ? ownError : undefined);

  const submit = async () => {
    rememberFocus();
    setWasCancelled(false);
    const result = await form.submit(onSubmit);
    setWasCancelled(result === 'cancelled');
  };

  return (
    <form
      className="af-form"
      aria-label={label}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p ref={errorRef} tabIndex={-1} className="af-error" hidden={formError === undefined}>
        {formError}
      </p>
      {/* One attribute locks every input and re-renders no field. */}
      <fieldset className="af-lock" disabled={isLocked}>
        {children}
      </fieldset>
      {/* Outside the fieldset, so they keep focus and stay usable during a submit. */}
      <div className="af-actions">
        {/* aria-disabled, not disabled: a second submit is ignored by the form anyway. */}
        <button ref={submitRef} type="submit" aria-disabled={isLocked}>
          {submitLabel}
        </button>
        {isCancellable && isLocked && (
          <button
            type="button"
            onClick={() => {
              form.cancel();
            }}
          >
            Cancel
          </button>
        )}
      </div>
      <p role="status" className="af-status">
        {wasCancelled ? 'Cancelled.' : statusMessage(submission, successMessage)}
      </p>
    </form>
  );
};
