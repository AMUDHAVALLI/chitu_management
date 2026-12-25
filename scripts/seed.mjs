// Invented sample data for a LOCAL database. Run after "npx supabase db reset".
import { createClient } from "@supabase/supabase-js";
import { adminClient, createUser, env } from "./lib.mjs";

const url = env("NEXT_PUBLIC_SUPABASE_URL");
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  throw new Error("Refusing to seed a database that is not local.");
}

const admin = adminClient();
const password = env("SEED_PASSWORD");
await createUser(admin, { email: "owner@example.test", password, name: "Sample Owner", role: "owner" });
const collector = await createUser(admin, {
  email: "collector@example.test", password, name: "Sample Collector", role: "collector",
});

const owner = createClient(url, env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
  auth: { persistSession: false },
});
const signedIn = await owner.auth.signInWithPassword({ email: "owner@example.test", password });
if (signedIn.error) throw signedIn.error;

const check = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

const names = ["Test Member A", "Test Member B", "Test Member C", "Test Member D", "Test Member E"];
const members = check(await owner.from("members").insert(names.map((name) => ({ name }))).select("id, name"));
const group = check(await owner.rpc("create_group", {
  p_name: "Sample 2 lakh", p_chit_value_paise: 20000000, p_seat_count: 25,
  p_start_month: "2027-01-01", p_due_day: 10, p_rounding: "keep_paise",
  p_rate_bps: 300, p_company_month_number: 2,
}));
for (const member of members) {
  check(await owner.rpc("assign_seats", { p_group: group, p_member: member.id, p_count: 5 }));
}
check(await owner.from("seats").update({ collector_id: collector })
  .eq("group_id", group).lte("seat_number", 5).select("id"));

const seats = check(await owner.from("seats").select("id").eq("group_id", group).order("seat_number"));
check(await owner.from("groups").update({ company_seat_id: seats[0].id }).eq("id", group).select("id"));

console.log("Seeded. Sign in as owner@example.test or collector@example.test with SEED_PASSWORD.");
