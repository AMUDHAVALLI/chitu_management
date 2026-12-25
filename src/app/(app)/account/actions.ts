"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { readForm, type FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { passwordSchema } from "@/lib/validation/schemas";

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const { data, error } = readForm(passwordSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  // An unlocked phone must not be enough: check the current password first.
  const check = createPlainClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false } });
  const signedIn = await check.auth.signInWithPassword({ email: auth.user!.email!, password: data.current });
  if (signedIn.error) return { error: t.account.wrongCurrent };

  const result = await supabase.auth.updateUser({ password: data.password });
  if (result.error) return { error: t.errors.generic };
  return { ok: true };
}
