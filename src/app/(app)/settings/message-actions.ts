"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { readForm, type FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { messageSettingsSchema } from "@/lib/validation/schemas";

export async function saveMessageSettings(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(messageSettingsSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const result = await supabase
    .from("settings")
    .update({ upi_id: data.upiId, upi_payee_name: data.payeeName, whatsapp_template: data.template })
    .eq("only_row", true)
    .select("id")
    .single();
  if (result.error) return { error: t.errors.generic };
  revalidatePath("/settings");
  return { ok: true };
}
