import type { z } from "zod";

export type FormState = { error?: string; ok?: boolean };

/** Validates a form; on failure returns the first message to show. */
export function readForm<S extends z.ZodType>(
  schema: S,
  form: FormData,
): { data: z.output<S>; error?: never } | { data?: never; error: string } {
  const result = schema.safeParse(Object.fromEntries(form));
  return result.success ? { data: result.data } : { error: result.error.issues[0].message };
}
