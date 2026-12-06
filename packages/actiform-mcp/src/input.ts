import { REDACTED } from './redact';
import type { FieldMeta } from './spec';

/** The agent called a tool wrongly. Shown to it as an error, not as a field verdict. */
export class ToolInputError extends Error {}

export const MAX_STRING = 10_000;

const hasControlCharacter = (text: string): boolean => {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    // Tab, line feed and carriage return are ordinary text. The rest are not.
    if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      return true;
    }
  }
  return false;
};

/**
 * Checks what only the tool layer can know: the declared type, and that the text is plain.
 * Whether the value is acceptable to the form is the engine's call, not made here.
 * Messages never repeat the value, which may be a secret.
 */
export const checkValue = (meta: FieldMeta, value: unknown): string | number | boolean => {
  if (typeof value !== meta.type) {
    const sent = typeof value;
    throw new ToolInputError(
      `"${meta.label}" takes a ${meta.type}, but you sent a ${sent}. ` +
        (meta.type === 'number'
          ? 'Send a JSON number such as 42, not a string.'
          : meta.type === 'boolean'
            ? 'Send true or false, not text.'
            : 'Send text as a JSON string.'),
    );
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new ToolInputError('Numbers must be finite.');
  }
  if (typeof value === 'string') {
    if (value.length > MAX_STRING) {
      throw new ToolInputError(`Text is limited to ${String(MAX_STRING)} characters.`);
    }
    if (hasControlCharacter(value)) {
      throw new ToolInputError('Text may not contain control characters.');
    }
  }
  return value as string | number | boolean;
};

/** A list of allowed values is metadata the engine does not know, so it is checked here. */
export const checkOptions = (meta: FieldMeta, value: string | number | boolean): string | null => {
  if (!meta.options || meta.options.includes(value as string | number)) {
    return null;
  }
  const allowed = meta.sensitive === true ? REDACTED : meta.options.join(', ');
  return `Must be one of: ${allowed}.`;
};
