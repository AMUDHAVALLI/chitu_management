"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { readForm, type FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { newCollectorSchema, resetPasswordSchema } from "@/lib/validation/schemas";

export async function addCollector(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(newCollectorSchema, form);
  if (!data) return { error };

  const admin = createAdminClient();
  const created = await admin.auth.admin.createUser({
    email: data.email,
    password: data.password,
    email_confirm: true,
  });
  if (created.error) {
    return { error: created.error.code === "email_exists" ? t.errors.emailTaken : t.errors.generic };
  }

  const profile = await admin
    .from("profiles")
    .insert({ id: created.data.user.id, name: data.name, phone: data.phone, role: "collector" });
  if (profile.error) {
    await admin.auth.admin.deleteUser(created.data.user.id);
    return { error: t.errors.generic };
  }
  revalidatePath("/settings");
  return { ok: true };
}

export async function setUserActive(userId: string, active: boolean): Promise<FormState> {
  const owner = await requireOwner();
  if (userId === owner.id) return { error: t.errors.generic };

  const supabase = await createClient();
  const result = await supabase
    .from("profiles")
    .update({ active })
    .eq("id", userId)
    .select("id")
    .single();
  if (result.error) return { error: t.errors.generic };
  revalidatePath("/settings");
  return { ok: true };
}

export async function setCollectorPassword(userId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(resetPasswordSchema, form);
  if (!data) return { error };

  // Only a collector's password can be set this way, never another owner's.
  const supabase = await createClient();
  const target = await supabase.from("profiles").select("role").eq("id", userId).single();
  if (target.data?.role !== "collector") return { error: t.errors.generic };

  const result = await createAdminClient().auth.admin.updateUserById(userId, { password: data.password });
  if (result.error) return { error: t.errors.generic };
  return { ok: true };
}
