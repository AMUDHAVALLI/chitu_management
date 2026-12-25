import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

// These tests create users and data, so they must never touch a hosted project.
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) {
  throw new Error("Database tests only run against a local Supabase.");
}

export type Client = SupabaseClient<Database>;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin: Client = createClient<Database>(url, process.env.SUPABASE_SECRET_KEY!, options);
export const anonymous = (): Client => createClient<Database>(url, publishable, options);

export async function signedInUser(role: "owner" | "collector" | null) {
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const id = created.data.user.id;
  if (role) {
    const { error } = await admin.from("profiles").insert({ id, name: `Test ${role}`, role });
    if (error) throw new Error(error.message);
  }
  const client = anonymous();
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id, client };
}
