/**
 * TEMPORARY, to try the timer on 3 January 2027. Remove this file, its use in the
 * cron route, tests/db/sms-test-round.test.ts and the two "sms-test" database jobs.
 * On any other day it does nothing.
 */
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { t } from "@/lib/i18n/en";
import type { Database } from "@/lib/supabase/database.types";
import { sendSms, type GatewayConfig } from "./gateway";

const TEST_DATE = "2027-01-03";

/** One test SMS to everyone with a mobile number, whether they owe anything or not. */
export async function testRound(
  db: SupabaseClient<Database>,
  config: GatewayConfig,
  now = new Date(),
): Promise<{ test: true; queued: number; failed: number } | null> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
  if (today !== TEST_DATE) return null;
  const settings = await db.from("settings").select("sms_enabled").single();
  if (settings.error) throw new Error(settings.error.message);
  const result = { test: true as const, queued: 0, failed: 0 };
  if (!settings.data.sms_enabled) return result;

  const members = await db.from("members").select("phone").not("phone", "is", null).neq("phone", "").limit(25);
  if (members.error) throw new Error(members.error.message);
  for (const mobile of new Set(members.data.map((m) => m.phone!))) {
    try {
      await sendSms(config, { id: randomUUID(), mobile, text: t.sms.testMessage });
      result.queued++;
    } catch {
      result.failed++;
    }
  }
  return result;
}
