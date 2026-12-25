"use server";

import { redirect } from "next/navigation";
import { readForm, type FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation/schemas";

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = readForm(loginSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const result = await supabase.auth.signInWithPassword(data);
  if (result.error) return { error: t.login.failed };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
