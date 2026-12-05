// Core compiles without the DOM lib or Node types. These are the only globals it
// (and XState's own declarations) needs. Both platforms provide them.
interface AbortSignal {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void): void;
}

declare class AbortController {
  readonly signal: AbortSignal;
  abort(reason?: unknown): void;
}

declare function queueMicrotask(callback: () => void): void;
