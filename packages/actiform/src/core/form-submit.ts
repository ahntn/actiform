import { toErrorMessage } from './field-errors';
import type { Lifecycle } from './form-machine';
import { findInvalidPath } from './invalid-path';
import type { InternalNode } from './node';
import type { PendingWork } from './pending-work';
import { applyServerErrors } from './server-errors';
import { isSubmitError, type SubmitErrorDetails } from './submit-error';

export type SubmitResult = 'success' | 'invalid' | 'error' | 'cancelled';

export type SubmitHandler<TValue = unknown> = (
  values: TValue,
  context: { signal: AbortSignal },
) => unknown;

type Run = {
  controller: AbortController;
  promise: Promise<SubmitResult>;
  resolve: (result: SubmitResult) => void;
};

type Form = { root: InternalNode; work: PendingWork; lifecycle: Lifecycle };

const createRun = (): Run => {
  let resolve: Run['resolve'] = () => undefined;
  const promise = new Promise<SubmitResult>((done) => {
    resolve = done;
  });
  return { controller: new AbortController(), promise, resolve };
};

/** Resolves once `isDone` holds, looking again after the root or the queue changes. */
const waitUntil = (form: Form, signal: AbortSignal, isDone: () => boolean): Promise<void> =>
  new Promise((resolve) => {
    const check = () => {
      // Looked at after the current stack, so a transition in progress can finish.
      queueMicrotask(() => {
        if (isDone()) {
          stopRoot();
          stopIdle();
          resolve();
        }
      });
    };
    const stopRoot = form.root.subscribe(check);
    const stopIdle = form.work.onIdle(check);
    signal.addEventListener('abort', check);
    check();
  });

export const createSubmitter = (form: Form) => {
  const { root, work, lifecycle } = form;
  let active: Run | undefined;

  // A run that is no longer active has been cancelled, and its late results are dropped.
  const finish = (run: Run, event: Parameters<Lifecycle['send']>[0], result: SubmitResult) => {
    if (active === run) {
      // Cleared first, so a status listener can start the next submit.
      active = undefined;
      lifecycle.send(event);
      run.resolve(result);
    }
  };

  const reject = async (run: Run, details: SubmitErrorDetails) => {
    const error = applyServerErrors(root, details);
    // The new errors reach the parents' counters in queued work.
    await waitUntil(form, run.controller.signal, () => active !== run || work.isIdle());
    // Cancelled meanwhile: finish ignores a run that is no longer active.
    finish(run, { type: 'fail', error, path: findInvalidPath(root) }, 'error');
  };

  const execute = async (run: Run, handler: SubmitHandler) => {
    // Server errors from the last attempt would otherwise block this one for good.
    root.clearExternalErrors();
    // Throws on a dependency loop that only showed once the fields were created.
    root.send({ type: 'validate' });
    await waitUntil(
      form,
      run.controller.signal,
      () => active !== run || (work.isIdle() && !root.getFlags().checking),
    );
    if (active !== run) {
      return;
    }
    if (root.getFlags().invalid) {
      finish(run, { type: 'invalid', path: findInvalidPath(root) }, 'invalid');
      return;
    }
    lifecycle.send({ type: 'pass' });
    // A status listener may have cancelled just now.
    if (active !== run) {
      return;
    }
    try {
      await handler(root.getValue(), { signal: run.controller.signal });
    } catch (error) {
      // A cancelled run's late server errors must not land on the form.
      if (active !== run || !isSubmitError(error)) {
        throw error;
      }
      await reject(run, error.details);
      return;
    }
    finish(run, { type: 'succeed' }, 'success');
  };

  /** Aborts the handler and every running check, and unlocks. Does nothing when idle. */
  const cancel = () => {
    const run = active;
    if (!run) {
      return;
    }
    active = undefined;
    run.controller.abort();
    // Before unlocking, so a status listener's next submit does not lose its checks.
    root.cancelChecks();
    lifecycle.send({ type: 'cancel' });
    run.resolve('cancelled');
  };

  return {
    cancel,
    submit: (handler: SubmitHandler): Promise<SubmitResult> => {
      if (active) {
        return active.promise;
      }
      const run = createRun();
      active = run;
      lifecycle.send({ type: 'submit' });
      if (active === run) {
        execute(run, handler).catch((error: unknown) => {
          // A loop can throw halfway through validate, leaving checks running.
          if (active === run) {
            root.cancelChecks();
          }
          finish(run, { type: 'fail', error: toErrorMessage(error) }, 'error');
        });
      }
      return run.promise;
    },
  };
};
