import { createArrayNode } from './array-node';
import { checkDefinition } from './check-definition';
import type { ObjectDef, Shape } from './definition-types';
import { createDependencyGraph } from './dependency-graph';
import { createFieldNode } from './field-node';
import type { FormEnv } from './node';
import type { FormNode } from './node-types';
import { createObjectNode } from './object-node';
import { createPendingWork } from './pending-work';

export type FormOptions = {
  /** While true, user input, code-set values and array operations are ignored. */
  isLocked?(): boolean;
};

const createEnv = (options: FormOptions): FormEnv => {
  let depth = 0;
  const isRestoring = () => depth > 0;
  const work = createPendingWork();
  const env: FormEnv = {
    work,
    graph: createDependencyGraph(isRestoring, work.defer),
    isLocked: () => options.isLocked?.() ?? false,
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
  options: FormOptions = {},
): FormNode<TShape> => {
  checkDefinition(definition);
  const root = createObjectNode(createEnv(options), definition, { key: '' });
  // The one cast between the untyped tree and the types of the definition.
  return root as unknown as FormNode<TShape>;
};
