import { createActor } from 'xstate';

import { aggregateMachine, registerAggregate } from './aggregate-machine';
import type { AggregateOptions } from './definition-types';
import type { Flags } from './flags';
import { announceCommit, toListener, type FormEnv, type InternalNode } from './node';
import type { AggregateCommand } from './node-types';

type AggregateSpec = {
  env: FormEnv;
  options: AggregateOptions<unknown>;
  uids: readonly string[];
  getValue: () => unknown;
};

/** The actor behind an object or array, with the parts the two kinds share. */
export const createAggregateActor = (spec: AggregateSpec) => {
  const { env, options, uids, getValue } = spec;
  const actor = createActor(aggregateMachine, {
    input: {
      uids,
      hasValidator: options.validate !== undefined || options.validateAsync !== undefined,
      hasAsync: options.validateAsync !== undefined,
    },
  });
  registerAggregate(actor, { options, getValue });
  let isScheduled = false;
  actor.subscribe((snapshot) => {
    if (snapshot.matches('waiting') && !isScheduled) {
      isScheduled = true;
      env.work.defer(() => {
        isScheduled = false;
        // The form may have been destroyed in the meantime.
        if (actor.getSnapshot().status === 'active') {
          actor.send({ type: 'run' });
        }
      });
    }
  });
  actor.start();
  return actor;
};

export type AggregateActor = ReturnType<typeof createAggregateActor>;

export const getAggregateFlags = (actor: AggregateActor, isReordered: boolean): Flags => {
  const snapshot = actor.getSnapshot();
  const { counts, errors } = snapshot.context;
  const hasOwnError = [errors.sync, errors.async, errors.external].some(
    (error) => error !== undefined,
  );
  return {
    invalid: hasOwnError || counts.invalid > 0,
    checking: !snapshot.matches('settled') || counts.checking > 0,
    dirty: isReordered || counts.dirty > 0,
    touched: counts.touched > 0,
    pending: counts.pending > 0,
  };
};

/** Handles the error commands, which objects and arrays treat alike. */
export const sendError = (actor: AggregateActor, command: AggregateCommand): boolean => {
  if (command.type !== 'setError' && command.type !== 'clearError') {
    return false;
  }
  actor.send(command);
  return true;
};

/** The members that are the same for objects and arrays. */
export const sharedMembers = (env: FormEnv, actor: AggregateActor, self: () => InternalNode) => ({
  isDestroyed: false,
  getSnapshot: () => actor.getSnapshot(),
  subscribe: (listener: () => void) => toListener(actor, listener),
  childCommitted: () => {
    actor.send({ type: 'committed' });
    announceCommit(env, self());
  },
  restoredBelow: () => {
    actor.send({ type: 'restoredBelow' });
  },
  attach: () => undefined,
});
