/** Where a dependency path starts from. */
export type DependencyOrigin = 'root' | 'sibling' | 'row';

/**
 * A relative dependency. TValue is declared by the author, not checked against the
 * target: a field is typed before the object around it exists.
 */
export type Dep<TValue> = {
  readonly from: DependencyOrigin;
  readonly path: string;
  /** Never set. It only carries the type. */
  readonly type?: TValue;
};

/** A plain string is an absolute path. */
export type DependencyEntry = string | Dep<unknown>;

export type DependencyPaths = {
  /** A path starting beside this field. */
  path: <TValue = unknown>(relative: string) => Dep<TValue>;
  /** A path starting at the nearest array row. */
  row: <TValue = unknown>(relative: string) => Dep<TValue>;
};

export type DependencyDeclaration<
  TDeps extends readonly DependencyEntry[] = readonly DependencyEntry[],
> = TDeps | ((paths: DependencyPaths) => TDeps);

const PATHS: DependencyPaths = {
  path: (relative) => ({ from: 'sibling', path: relative }),
  row: (relative) => ({ from: 'row', path: relative }),
};

export type DependencyRef = { from: DependencyOrigin; segments: string[] };

export const toRefs = (declaration: DependencyDeclaration | undefined): DependencyRef[] => {
  const entries = typeof declaration === 'function' ? declaration(PATHS) : (declaration ?? []);
  return entries.map((entry) => {
    const { from, path } =
      typeof entry === 'string' ? { from: 'root' as const, path: entry } : entry;
    return { from, segments: path.split('.') };
  });
};

export const isIndex = (segment: string): boolean => /^(0|[1-9]\d*)$/.test(segment);
