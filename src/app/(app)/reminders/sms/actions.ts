"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { dbMessage } from "@/lib/db-errors";
import type { FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { gatewayConfig, sendSms } from "@/lib/sms/gateway";
import { refreshStatuses } from "@/lib/sms/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function setSms(enabled: boolean): Promise<FormState> {
  await requireOwner();
  const supabase = await createClient();
  const result = await supabase.from("settings").update({ sms_enabled: enabled }).eq("only_row", true);
  if (result.error) return { error: dbMessage(result.error) };
  revalidatePath("/reminders/sms");
  return { ok: true };
}

export async function testSms(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const config = gatewayConfig();
  if (!config) return { error: t.sms.notSetUp };
  const mobile = String(form.get("mobile") ?? "").trim();
  if (!/^[6-9]\d{9}$/.test(mobile)) return { error: t.errors.phone };
  try {
    await sendSms(config, { id: randomUUID(), mobile, text: t.sms.testMessage, urgent: true });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  return { ok: true };
}

export async function checkStatuses(): Promise<FormState> {
  await requireOwner();
  const config = gatewayConfig();
  if (!config) return { error: t.sms.notSetUp };
  await refreshStatuses(createAdminClient(), config);
  revalidatePath("/reminders/sms");
  return { ok: true };
}
