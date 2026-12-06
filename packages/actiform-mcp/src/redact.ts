export const REDACTED = '[redacted]';

const MAX_MESSAGE = 300;

const isEmpty = (value: unknown): boolean => value === '' || value === null || value === undefined;

/** What the agent may see of a value. An empty secret is shown as empty: that is not a leak. */
export const showValue = (value: unknown, sensitive: boolean): unknown =>
  sensitive && !isEmpty(value) ? REDACTED : value;

/**
 * Validator messages are written by the form author and may quote the value ("x is
 * taken"). For a sensitive field the quoted value is removed, and any message is capped.
 */
export const showMessage = (message: string, secret: unknown, sensitive: boolean): string => {
  let shown = message;
  if (sensitive && typeof secret === 'string' && secret !== '') {
    shown = shown.split(secret).join(REDACTED);
  }
  return shown.length > MAX_MESSAGE ? `${shown.slice(0, MAX_MESSAGE)}…` : shown;
};
