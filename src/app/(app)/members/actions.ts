"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { readForm, type FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { memberSchema } from "@/lib/validation/schemas";

export async function saveMember(
  memberId: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(memberSchema, form);
  if (!data) return { error };
  if (memberId && data.introducedBy === memberId) return { error: t.errors.generic };

  const row = {
    name: data.name,
    phone: data.phone,
    introduced_by: data.introducedBy,
    notes: data.notes,
  };
  const supabase = await createClient();
  const query = memberId
    ? supabase.from("members").update(row).eq("id", memberId)
    : supabase.from("members").insert(row);
  const saved = await query.select("id").single();
  if (saved.error) return { error: t.errors.generic };

  revalidatePath("/members");
  if (!memberId) redirect(`/members/${saved.data.id}`);
  return { ok: true };
}
