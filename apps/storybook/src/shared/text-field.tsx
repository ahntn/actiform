import type { FieldNode, FormNode } from 'actiform';
import { useField, useSubmission } from 'actiform/react';
import { useId } from 'react';

import type { FocusRegistry } from './focus-registry';

type TextFieldProps = {
  node: FieldNode<string> | undefined;
  form: FormNode;
  registry: FocusRegistry;
  label: string;
  type?: 'text' | 'password' | 'email';
  inputMode?: 'decimal' | 'numeric';
  hint?: string;
  isReadOnly?: boolean;
  /** Shows an error as soon as there is one, for checks that run while typing. */
  showsErrorAtOnce?: boolean;
};

export const TextField = (props: TextFieldProps) => {
  const { node, form, registry, label, type = 'text', inputMode, hint } = props;
  const { isReadOnly = false, showsErrorAtOnce = false } = props;
  const field = useField(node);
  const hasAttempted = useSubmission(form, (submission) => submission.attempts > 0);
  const id = useId();
  if (!node) {
    return null;
  }
  // Not while the user is still on their first pass through the field.
  const error = showsErrorAtOnce || field.isTouched || hasAttempted ? field.error : undefined;
  const hintId = hint === undefined ? undefined : `${id}-hint`;
  const errorId = error === undefined ? undefined : `${id}-error`;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');
  return (
    <div className="af-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={registry.register(node)}
        type={type}
        inputMode={inputMode}
        autoComplete="off"
        readOnly={isReadOnly}
        value={field.value ?? ''}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        onChange={(event) => {
          field.onChange(event.target.value);
        }}
        onBlur={field.onBlur}
      />
      {hint !== undefined && (
        <p id={hintId} className="af-hint">
          {hint}
        </p>
      )}
      {field.isChecking && <p className="af-hint">Checking…</p>}
      {error !== undefined && (
        <p id={errorId} className="af-error">
          {error}
        </p>
      )}
    </div>
  );
};
