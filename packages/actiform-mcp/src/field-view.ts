import { z } from 'zod';

import { showMessage, showValue } from './redact';
import type { validationSchema } from './schemas';
import type { FieldEntry } from './session';

type Validation = z.infer<typeof validationSchema>;

const CONSTRAINT_KEYS = [
  'minLength',
  'maxLength',
  'pattern',
  'format',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
];

/** Length, range and pattern rules read from the author's schema, when there is one. */
export const getConstraints = ({ meta }: FieldEntry): Record<string, unknown> | undefined => {
  if (!meta.schema) {
    return undefined;
  }
  const json = z.toJSONSchema(meta.schema, { unrepresentable: 'any' }) as Record<string, unknown>;
  const found = CONSTRAINT_KEYS.filter((key) => json[key] !== undefined);
  return found.length > 0 ? Object.fromEntries(found.map((key) => [key, json[key]])) : undefined;
};

/** For comparing before and after. Never sent to the agent. */
export const getRawValue = ({ node }: FieldEntry): unknown => node.getSnapshot().context.current;

export const getValue = ({ node, meta }: FieldEntry): unknown =>
  showValue(node.getSnapshot().context.current, meta.sensitive === true);

/** The engine's own verdict, passed on as it is. Nothing here decides validity. */
export const getValidation = ({ node, meta }: FieldEntry): Validation => {
  const { context } = node.getSnapshot();
  const flags = node.getFlags();
  const sensitive = meta.sensitive === true;
  const errors = Object.values(context.errors)
    .filter((error): error is string => typeof error === 'string')
    .map((error) => showMessage(error, context.inFlight, sensitive));
  const status = flags.checking
    ? 'checking'
    : flags.invalid
      ? 'invalid'
      : context.isValidated && !context.isPending
        ? 'valid'
        : 'unchecked';
  return { status, errors: [...new Set(errors)] };
};
