import { startField } from './create-field';
import type { FieldDef } from './definition-types';
import { toRefs } from './dependency-refs';
import { hasValidationError } from './field-errors';
import type { Flags } from './flags';
import {
  announceCommit,
  announceRestore,
  toListener,
  type FormEnv,
  type InternalNode,
  type Position,
  type Seed,
} from './node';
import type { FieldNode } from './node-types';
import type { FieldEvent } from './types';

type FieldInternal = InternalNode & FieldNode;

export const createFieldNode = (
  env: FormEnv,
  def: FieldDef<unknown>,
  position: Position,
  seed?: Seed,
): FieldInternal => {
  const isDefault = seed !== undefined && !seed.isHydrated;
  const actor = startField(isDefault ? { ...def.config, default: seed.value } : def.config, {
    getDependencies: () => env.graph.read(node),
    isLocked: env.isLocked,
  });

  const send = (event: FieldEvent) => {
    if (node.isDestroyed) {
      return;
    }
    // Under the lock, only the form may abort a check: submit would gate on it.
    if (event.type === 'cancel' && env.isLocked()) {
      return;
    }
    if (event.type === 'reset' || event.type === 'hydrate') {
      // Restoring inside a restore is the form's own work, which the lock lets through.
      if (env.isLocked() && !env.isRestoring()) {
        return;
      }
      env.restore(() => {
        env.graph.forget(node);
        actor.send(event);
      });
      announceRestore(env, node);
      return;
    }
    const before: unknown = actor.getSnapshot().context.inFlight;
    actor.send(event);
    const isEdit = event.type === 'change' || event.type === 'set';
    if (isEdit && !Object.is(before, actor.getSnapshot().context.inFlight)) {
      env.edited();
    }
  };

  const getFlags = (): Flags => {
    const snapshot = actor.getSnapshot();
    const { context, value } = snapshot;
    return {
      // Every source counts, including a server error and a user function that threw.
      invalid: hasValidationError(context.errors) || context.errors.external !== undefined,
      checking: snapshot.matches({ validity: 'checking' }),
      dirty: context.isDirty,
      touched: value.touch === 'touched',
      pending: context.isPending || value.validity === 'waiting',
    };
  };

  const node: FieldInternal = {
    kind: 'field',
    position,
    isDestroyed: false,
    getValue: () => actor.getSnapshot().context.current,
    getSnapshot: () => actor.getSnapshot(),
    getFlags,
    subscribe: (listener) => toListener(actor, listener),
    send,
    cancelChecks: () => {
      actor.send({ type: 'cancel' });
    },
    clearExternalErrors: () => {
      actor.send({ type: 'clearError' });
    },
    attach: () => {
      env.graph.link(node, toRefs(def.dependsOn));
      if (seed?.isHydrated) {
        // As a restore, so a field first created during a submit still gets its value.
        env.restore(() => {
          send({ type: 'hydrate', value: seed.value });
        });
      }
      let current = node.getValue();
      node.subscribe(() => {
        const next = node.getValue();
        if (!Object.is(next, current)) {
          current = next;
          announceCommit(env, node);
        }
      });
      actor.send({ type: 'mount' });
    },
    destroy: () => {
      node.isDestroyed = true;
      env.graph.remove(node);
      actor.stop();
    },
  };
  return node;
};
