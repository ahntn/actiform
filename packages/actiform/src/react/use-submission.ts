import { useCallback } from 'react';

import type { FormNode, FormSummary, SubmissionState } from '../core/index';
import { shallowEqual } from './shallow-equal';
import { identity, useSelection, type IsEqual } from './use-selection';

type UseFormSlice<TSource> = {
  (form: FormNode): TSource;
  <TSelected>(
    form: FormNode,
    selector: (source: TSource) => TSelected,
    isEqual?: IsEqual<TSelected>,
  ): TSelected;
};

const useSubmissionImplementation = (
  form: FormNode,
  selector: (state: SubmissionState) => unknown = identity,
  isEqual: IsEqual<unknown> = shallowEqual,
): unknown => {
  const subscribe = useCallback(
    (listener: () => void) => form.submission.subscribe(listener),
    [form],
  );
  const read = useCallback(() => form.submission.getSnapshot(), [form]);
  return useSelection(subscribe, read, selector, isEqual);
};

const useSummaryImplementation = (
  form: FormNode,
  selector: (summary: FormSummary) => unknown = identity,
  isEqual: IsEqual<unknown> = shallowEqual,
): unknown => {
  const subscribe = useCallback((listener: () => void) => form.subscribe(listener), [form]);
  const read = useCallback(() => form.getSummary(), [form]);
  return useSelection(subscribe, read, selector, isEqual);
};

/** The submit lifecycle. Select from it to re-render on one part, such as the lock. */
export const useSubmission = useSubmissionImplementation as UseFormSlice<SubmissionState>;

/** Whether the whole form is valid, dirty or checking. */
export const useSummary = useSummaryImplementation as UseFormSlice<FormSummary>;
