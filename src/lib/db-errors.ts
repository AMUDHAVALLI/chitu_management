import { t } from "./i18n/en";

/** Turns a code raised by the database into a sentence. */
export function dbMessage(error: { message: string }): string {
  return (t.db as Record<string, string>)[error.message] ?? t.errors.generic;
}
