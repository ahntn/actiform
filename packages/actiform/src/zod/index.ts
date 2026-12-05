// Types only: the schema does the work, so this entry never imports Zod at runtime.
import type { ZodType } from 'zod';

type Parsed = { success: boolean; error?: { issues: { message: string }[] } };

const firstMessage = (result: Parsed): string | undefined =>
  result.success ? undefined : result.error?.issues[0]?.message;

/**
 * A `validate` function from a schema, for a field, object or array. Only the verdict is
 * used: transforms and coercion do not change the value, so parsing belongs in `updater`.
 */
export const zodValidator =
  <TValue>(schema: ZodType<unknown, TValue>) =>
  (value: TValue): string | undefined =>
    firstMessage(schema.safeParse(value));

/**
 * A `validateAsync` function, for schemas with async refinements. Zod takes no abort
 * signal: a check for a replaced value finishes and its result is dropped.
 */
export const zodAsyncValidator =
  <TValue>(schema: ZodType<unknown, TValue>) =>
  async (value: TValue): Promise<string | undefined> =>
    firstMessage(await schema.safeParseAsync(value));
