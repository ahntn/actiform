/** A promise that does not settle, to hold a form or a check in progress. */
export const never = (): Promise<undefined> => new Promise<undefined>(() => undefined);
