import { createActor, setup } from 'xstate';

export type SubmitStatus = 'idle' | 'validating' | 'submitting' | 'success' | 'error';

/** Where the form is in its submit lifecycle. Plain data. */
export type SubmissionState = {
  status: SubmitStatus;
  /** Submits accepted since the form was created, reset or hydrated. */
  attempts: number;
  /** Set when a submit found something invalid. An empty string is the form itself. */
  firstInvalidPath?: string | undefined;
  /** The form-level error. */
  error?: string | undefined;
};

type Context = Omit<SubmissionState, 'status'>;

type LifecycleEvent =
  | { type: 'submit' }
  | { type: 'pass' }
  | { type: 'invalid'; path: string | undefined }
  | { type: 'succeed' }
  | { type: 'fail'; error: string | undefined; path?: string | undefined }
  | { type: 'cancel' }
  | { type: 'reset' }
  | { type: 'edit' };

const base = setup({ types: { context: {} as Context, events: {} as LifecycleEvent } });

const clearOutcome = base.assign({ firstInvalidPath: undefined, error: undefined });

const formMachine = base.createMachine({
  id: 'form',
  context: { attempts: 0 },
  initial: 'idle',
  on: {
    reset: { target: '.idle', actions: [clearOutcome, base.assign({ attempts: 0 })] },
  },
  states: {
    idle: { on: { submit: 'validating' } },
    validating: {
      entry: [clearOutcome, base.assign({ attempts: (scope) => scope.context.attempts + 1 })],
      on: {
        pass: 'submitting',
        invalid: {
          target: 'idle',
          actions: base.assign({
            firstInvalidPath: (scope) =>
              scope.event.type === 'invalid' ? scope.event.path : undefined,
          }),
        },
        fail: { target: 'error' },
        cancel: 'idle',
      },
    },
    submitting: { on: { succeed: 'success', fail: { target: 'error' }, cancel: 'idle' } },
    success: { on: { submit: 'validating', edit: { target: 'idle', actions: clearOutcome } } },
    error: {
      entry: base.assign((scope) =>
        scope.event.type === 'fail'
          ? { error: scope.event.error, firstInvalidPath: scope.event.path }
          : {},
      ),
      on: { submit: 'validating', edit: { target: 'idle', actions: clearOutcome } },
    },
  },
});

export const createLifecycle = () => {
  const actor = createActor(formMachine);
  actor.start();
  let cached: SubmissionState = { status: 'idle', attempts: 0 };

  // The same object until something changes, as useSyncExternalStore requires.
  const getSnapshot = (): SubmissionState => {
    const { value, context } = actor.getSnapshot();
    const { attempts, firstInvalidPath, error } = context;
    if (
      cached.status !== value ||
      cached.attempts !== attempts ||
      cached.firstInvalidPath !== firstInvalidPath ||
      cached.error !== error
    ) {
      cached = { status: value, attempts, firstInvalidPath, error };
    }
    return cached;
  };
  const isLocked = () => {
    const { status } = getSnapshot();
    return status === 'validating' || status === 'submitting';
  };

  return {
    send: (event: LifecycleEvent) => {
      actor.send(event);
    },
    getSnapshot,
    isLocked,
    /** The user or code changed a value, which ends a success or error status. */
    edited: () => {
      const { status } = getSnapshot();
      if (status === 'success' || status === 'error') {
        actor.send({ type: 'edit' });
      }
    },
    subscribe: (listener: () => void): (() => void) => {
      const subscription = actor.subscribe(() => {
        listener();
      });
      return () => {
        subscription.unsubscribe();
      };
    },
    stop: () => {
      actor.stop();
    },
  };
};

export type Lifecycle = ReturnType<typeof createLifecycle>;
