"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { dbMessage } from "@/lib/db-errors";
import type { FormState } from "@/lib/forms";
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
