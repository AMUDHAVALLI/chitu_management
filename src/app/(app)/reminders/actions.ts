"use server";

import { revalidatePath } from "next/cache";
import { appUrl } from "@/lib/app-url";
import { requireOwner } from "@/lib/auth";
import { todayIST } from "@/lib/dates";
import { dbMessage } from "@/lib/db-errors";
import type { FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { gatewayConfig } from "@/lib/sms/gateway";
import { sendNow } from "@/lib/sms/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function createLinks(memberIds: string[]): Promise<FormState> {
  await requireOwner();
  const supabase = await createClient();
  const result = await supabase.rpc("ensure_bill_links", { p_members: memberIds });
  if (result.error) return { error: dbMessage(result.error) };
  revalidatePath("/reminders");
  return { ok: true };
}

export async function resetLink(memberId: string): Promise<FormState> {
  await requireOwner();
  const supabase = await createClient();
  const result = await supabase.rpc("reset_bill_link", { p_member: memberId });
  if (result.error) return { error: dbMessage(result.error) };
  revalidatePath("/reminders");
  return { ok: true };
}

export async function sendSmsNow(memberId: string): Promise<FormState> {
  await requireOwner();
  const config = gatewayConfig();
  if (!config) return { error: t.sms.notSetUp };
  const result = await sendNow(createAdminClient(), config, await appUrl(), memberId, todayIST());
  revalidatePath("/reminders");
  return result.error ? { error: result.error } : { ok: true };
}
