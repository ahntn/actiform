import { getField, type FormNode, type SubmissionState } from 'actiform';
import { useEffect, useRef, type RefObject } from 'react';

import type { FocusRegistry } from './focus-registry';

type SubmitFocusOptions = {
  form: FormNode;
  submission: SubmissionState;
  registry: FocusRegistry;
  errorRef: RefObject<HTMLElement | null>;
  submitRef: RefObject<HTMLElement | null>;
};

/**
 * Moves focus once a submit has settled. In an effect, so the fieldset is enabled again:
 * a disabled input cannot take focus.
 *
 * Returns the function to call just before submitting.
 */
export const useSubmitFocus = (options: SubmitFocusOptions): (() => void) => {
  const { form, submission, registry, errorRef, submitRef } = options;
  const before = useRef<Element>(null);

  useEffect(() => {
    const { status, firstInvalidPath, error } = submission;
    if (status === 'validating' || status === 'submitting') {
      return;
    }
    const previous = before.current;
    before.current = null;
    if (firstInvalidPath !== undefined) {
      // Resolved now, because the path is not kept up to date as rows move.
      const node = firstInvalidPath === '' ? undefined : getField(form, firstInvalidPath);
      if (!node || !registry.focus(node)) {
        errorRef.current?.focus();
      }
    } else if (error !== undefined) {
      errorRef.current?.focus();
    } else if (previous && document.activeElement === document.body) {
      // Disabling the fieldset dropped focus, so put it back.
      const target = previous.isConnected ? previous : submitRef.current;
      (target as HTMLElement | null)?.focus();
    }
  }, [submission, form, registry, errorRef, submitRef]);

  return () => {
    before.current = document.activeElement;
  };
};
