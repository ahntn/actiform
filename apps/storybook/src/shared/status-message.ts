import type { SubmissionState } from 'actiform';

/** What a screen reader hears about the submit lifecycle. */
export const statusMessage = (submission: SubmissionState, successMessage: string): string => {
  const { status, firstInvalidPath } = submission;
  if (status === 'validating') {
    return 'Checking the form…';
  }
  if (status === 'submitting') {
    return 'Sending…';
  }
  if (status === 'success') {
    return successMessage;
  }
  // A server error is read from the focused element instead.
  return status === 'idle' && firstInvalidPath !== undefined ? 'Some fields need attention.' : '';
};
