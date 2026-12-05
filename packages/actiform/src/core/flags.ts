export const FLAG_NAMES = ['invalid', 'checking', 'dirty', 'touched', 'pending'] as const;

type FlagName = (typeof FLAG_NAMES)[number];

/** What a node reports about itself. */
export type Flags = Record<FlagName, boolean>;

/** How many direct children have each flag. */
export type Counts = Record<FlagName, number>;

export const NO_FLAGS: Readonly<Flags> = {
  invalid: false,
  checking: false,
  dirty: false,
  touched: false,
  pending: false,
};

export const NO_COUNTS: Readonly<Counts> = {
  invalid: 0,
  checking: 0,
  dirty: 0,
  touched: 0,
  pending: 0,
};

/** The change to a parent's counts, or undefined when no flag flipped. */
export const getDelta = (before: Flags, after: Flags): Counts | undefined => {
  if (FLAG_NAMES.every((name) => before[name] === after[name])) {
    return undefined;
  }
  const delta = { ...NO_COUNTS };
  for (const name of FLAG_NAMES) {
    delta[name] = Number(after[name]) - Number(before[name]);
  }
  return delta;
};

export const addCounts = (counts: Counts, delta: Counts): Counts => {
  const total = { ...counts };
  for (const name of FLAG_NAMES) {
    total[name] += delta[name];
  }
  return total;
};
