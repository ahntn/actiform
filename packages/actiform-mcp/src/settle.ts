import type { FormNode } from 'actiform';

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Waits until no check is running anywhere in the form, so a tool can answer with a
 * verdict instead of "still checking". Async validators and dependency reactions can
 * take a moment. Returns false if the time ran out.
 */
export const settle = async (form: FormNode, timeoutMs: number): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  // One tick first: reactions and batched dependency changes start in microtasks.
  await nextTick();
  while (form.getFlags().checking) {
    const left = deadline - Date.now();
    if (left <= 0) {
      return false;
    }
    await new Promise<void>((resolve) => {
      let unsubscribe = () => {};
      const timer = setTimeout(() => {
        unsubscribe();
        resolve();
      }, left);
      unsubscribe = form.subscribe(() => {
        if (!form.getFlags().checking) {
          clearTimeout(timer);
          unsubscribe();
          resolve();
        }
      });
    });
    // A finished check can start a dependent one on the next tick.
    await nextTick();
  }
  return true;
};
