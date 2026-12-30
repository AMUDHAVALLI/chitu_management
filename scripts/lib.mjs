import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import pg from "pg";

nextEnv.loadEnvConfig(process.cwd());

export function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} (see .env.example).`);
  return value;
}

/**
 * A direct database connection. A hosted Supabase signs its certificate with its own
 * authority (supabase-ca.crt, from the dashboard), so the server is checked against that.
 */
export function dbClient() {
  const url = new URL(env("DATABASE_URL"));
  if (!/\.supabase\.(com|co)$/.test(url.hostname)) return new pg.Client({ connectionString: url.href });
  url.searchParams.delete("sslmode");
  const ca = readFileSync(new URL("./supabase-ca.crt", import.meta.url), "utf8");
  return new pg.Client({ connectionString: url.href, ssl: { ca } });
}

export const adminClient = () =>
  createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false },
  });

export async function createUser(admin, { email, password, name, role }) {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw new Error(created.error.message);
  const profile = await admin.from("profiles").insert({ id: created.data.user.id, name, role });
  if (profile.error) throw new Error(profile.error.message);
  return created.data.user.id;
}
