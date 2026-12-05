/**
 * Counts the microtasks a form has queued: flag reports, dependency batches and validator
 * runs. Why: between two of them every flag can look settled while more is on the way, so
 * submit needs to know that nothing is queued.
 */
export const createPendingWork = () => {
  let count = 0;
  const listeners = new Set<() => void>();
  return {
    defer: (task: () => void): void => {
      count += 1;
      queueMicrotask(() => {
        try {
          task();
        } finally {
          count -= 1;
          if (count === 0) {
            for (const listener of [...listeners]) {
              listener();
            }
          }
        }
      });
    },
    isIdle: (): boolean => count === 0,
    /** Called each time the queue empties. Returns the unsubscribe function. */
    onIdle: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export type PendingWork = ReturnType<typeof createPendingWork>;
export type Defer = PendingWork['defer'];
