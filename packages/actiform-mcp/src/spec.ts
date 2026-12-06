import type { FormNode, SubmitHandler } from 'actiform';
import type { ZodType } from 'zod';

/**
 * What an actiform definition cannot tell an agent. A definition holds functions, so
 * the author describes each field the agent may touch. A field not listed here does
 * not exist as far as the agent can tell.
 */
export type FieldMeta = {
  type: 'string' | 'number' | 'boolean';
  /** Short name shown to the agent. */
  label: string;
  description?: string;
  required?: boolean;
  /** The only values the field accepts, when it is a choice. */
  options?: readonly (string | number)[];
  /** The value is never shown to the agent, in logs, or in error messages. */
  sensitive?: boolean;
  /** Read for constraints only (length, range, pattern). The form still does the validating. */
  schema?: ZodType;
};

export type FormSpec = {
  form: FormNode;
  title: string;
  description?: string;
  /**
   * Called with the composed values only after a person approved exactly those values.
   * Throw to report a failure; the agent is told it failed, without the message.
   */
  onSubmit: SubmitHandler;
  /** Dotted absolute paths, as in actiform, such as `address.city`. */
  fields: Readonly<Record<string, FieldMeta>>;
  /** How long a tool waits for async checks before it reports "checking". Defaults to 10000. */
  settleTimeoutMs?: number;
};
