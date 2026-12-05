/** Lets queued microtasks run: flag reports, dependency batches and validator runs. */
export const tick = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
};
