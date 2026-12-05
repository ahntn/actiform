import { createArrayNode } from './array-node';
import { checkDefinition } from './check-definition';
import type { ObjectDef, Shape, ValueOf } from './definition-types';
import { createDependencyGraph } from './dependency-graph';
import { createFieldNode } from './field-node';
import { createLifecycle, type Lifecycle } from './form-machine';
import { createSubmitter, type SubmitHandler } from './form-submit';
import type { FormEnv } from './node';
import type { AggregateCommand, FormNode } from './node-types';
import { createObjectNode } from './object-node';
import { createPendingWork, type PendingWork } from './pending-work';

const createEnv = (lifecycle: Lifecycle, work: PendingWork): FormEnv => {
  let depth = 0;
  const isRestoring = () => depth > 0;
  const env: FormEnv = {
    work,
    graph: createDependencyGraph(isRestoring, work.defer),
    isLocked: lifecycle.isLocked,
    edited: lifecycle.edited,
    isRestoring,
    restore: (work) => {
      depth += 1;
      try {
        work();
      } finally {
        depth -= 1;
      }
    },
    createNode: (def, position, seed) => {
      if (def.kind === 'field') {
        return createFieldNode(env, def, position, seed);
      }
      return def.kind === 'object'
        ? createObjectNode(env, def, position, seed)
        : createArrayNode(env, def, position, seed);
    },
  };
  return env;
};

export const createForm = <TShape extends Shape>(
  definition: ObjectDef<TShape>,
): FormNode<TShape> => {
  checkDefinition(definition);
  const lifecycle = createLifecycle();
  const work = createPendingWork();
  const root = createObjectNode(createEnv(lifecycle, work), definition, { key: '' });
  const submitter = createSubmitter({ root, work, lifecycle });
  const baseSend = root.send.bind(root);
  const baseDestroy = root.destroy.bind(root);
  let isDestroyed = false;
  let summary = { isValid: true, isDirty: false, isChecking: false };

  // Added to the root itself, not to a copy: its children hold it as their parent.
  const form = Object.assign(root, {
    submit: (handler: SubmitHandler<ValueOf<ObjectDef<TShape>>>) =>
      isDestroyed ? Promise.resolve('cancelled') : submitter.submit(handler as SubmitHandler),
    cancel: submitter.cancel,
    send: (command: AggregateCommand) => {
      if (command.type !== 'reset' && command.type !== 'hydrate') {
        baseSend(command);
        return;
      }
      // Cancelled first, which unlocks, so the restore is not ignored.
      submitter.cancel();
      baseSend(command);
      lifecycle.send({ type: 'reset' });
    },
    destroy: () => {
      isDestroyed = true;
      submitter.cancel();
      baseDestroy();
      lifecycle.stop();
    },
    submission: { getSnapshot: lifecycle.getSnapshot, subscribe: lifecycle.subscribe },
    getSummary: () => {
      const { invalid, dirty, checking } = root.getFlags();
      const next = { isValid: !invalid, isDirty: dirty, isChecking: checking };
      if (
        next.isValid !== summary.isValid ||
        next.isDirty !== summary.isDirty ||
        next.isChecking !== summary.isChecking
      ) {
        summary = next;
      }
      return summary;
    },
  });
  // The root has no parent to attach it, so the form does. Last, once the root is whole.
  root.attach();
  // The one cast between the untyped tree and the types of the definition.
  return form as unknown as FormNode<TShape>;
};
