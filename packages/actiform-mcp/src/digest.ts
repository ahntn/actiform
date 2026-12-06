import { createHash } from 'node:crypto';

// Keys sorted, so the same values always give the same text.
const stable = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(stable);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, inner]) => [key, stable(inner)]),
    );
  }
  return value;
};

/** A fingerprint of everything that would be submitted, secrets included. Never shown. */
export const digestOf = (values: unknown): string =>
  createHash('sha256')
    .update(JSON.stringify(stable(values)))
    .digest('hex');
