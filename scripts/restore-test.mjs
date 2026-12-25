// Proves that a backup can be restored: makes activity, backs up, WIPES the local
// database, restores, and compares every row. Local only. Destroys local data.
import { createClient } from "@supabase/supabase-js";
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gzipSync } from "node:zlib";
import { env } from "./lib.mjs";

const url = env("NEXT_PUBLIC_SUPABASE_URL");
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) || !/@(127\.0\.0\.1|localhost):/.test(env("DATABASE_URL"))) {
  throw new Error("The restore test wipes the database, so it only runs locally.");
}

const run = (command, extra = {}) =>
  execSync(command, { stdio: "pipe", env: { ...process.env, ...extra } }).toString();
const ok = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
async function signIn(password) {
  const client = createClient(url, env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), { auth: { persistSession: false } });
  // After a database reset, a reused connection can fail once or twice.
  for (let attempt = 1; ; attempt++) {
    const result = await client.auth.signInWithPassword({ email: "owner@example.test", password });
    if (!result.error) return client;
    if (attempt === 5) throw new Error(result.error.message);
    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  }
}

console.log("Preparing data...");
run("npx supabase db reset");
run("node scripts/seed.mjs");
let owner = await signIn(env("SEED_PASSWORD"));
const group = ok(await owner.from("groups").select("id").single()).id;
const seats = ok(await owner.from("seats").select("id, member_id").eq("group_id", group).order("seat_number"));
const month = ok(await owner.rpc("confirm_month", {
  p_group: group, p_month_number: 1, p_winner_seat: seats[6].id, p_auction_paise: 1850000, p_expected_due_paise: 750000,
}));
const bills = ok(await owner.from("bill_status").select("id").eq("month_id", month).order("seat_number"));
const pay = async (bill, amount) =>
  ok(await owner.rpc("record_receipt", {
    p_request_id: randomUUID(), p_allocations: [{ bill_id: bill, amount_paise: amount }],
    p_paid_on: "2026-01-05", p_mode: "cash",
  }));
await pay(bills[0].id, 750000);
const wrong = await pay(bills[1].id, 250050);
ok(await owner.rpc("cancel_receipt", { p_receipt: wrong, p_reason: "restore test" }));
ok(await owner.rpc("record_payout", {
  p_request_id: randomUUID(), p_month: month, p_amount_paise: 10000000, p_paid_on: "2026-01-20", p_mode: "bank",
}));
ok(await owner.rpc("ensure_bill_links", { p_members: [seats[0].member_id] }));

console.log("Backing up, wiping and restoring...");
const before = ok(await owner.rpc("export_backup"));
const folder = await mkdtemp(path.join(tmpdir(), "chitu-restore-"));
const file = path.join(folder, "backup.json.gz");
await writeFile(file, gzipSync(JSON.stringify(before)));
try {
  run("npx supabase db reset");
  const restorePassword = randomUUID();
  process.stdout.write(run(`node scripts/restore.mjs "${file}"`, { RESTORE_PASSWORD: restorePassword }));

  owner = await signIn(restorePassword);
  const after = ok(await owner.rpc("export_backup"));
  for (const key of ["users", "tables", "checks"]) {
    if (!isDeepStrictEqual(after[key], before[key])) throw new Error(`Restored ${key} differ from the backup.`);
  }
  // The restored system still works, including the change log's numbering.
  await pay(bills[2].id, 100);
  const rows = Object.values(before.tables).reduce((n, t) => n + t.length, 0);
  const refused = (label, target) => {
    try {
      run(`node scripts/restore.mjs "${target}"`, { RESTORE_PASSWORD: restorePassword });
    } catch {
      return console.log(`Refused, as it should be: ${label}.`);
    }
    throw new Error(`The restore should have refused: ${label}`);
  };
  refused("a database that already has data", file);

  // A file whose money does not add up must leave the database empty.
  const damaged = path.join(folder, "damaged.json.gz");
  const spoiled = { ...before, checks: { ...before.checks, paid_paise: before.checks.paid_paise + 1 } };
  await writeFile(damaged, gzipSync(JSON.stringify(spoiled)));
  run("npx supabase db reset");
  refused("a damaged file", damaged);
  // Restoring the good file now works only if the failed attempt left nothing behind.
  run(`node scripts/restore.mjs "${file}"`, { RESTORE_PASSWORD: restorePassword });
  console.log("The failed attempt left nothing behind.");

  console.log(`Restore test passed: ${rows} rows and ${before.users.length} accounts identical.`);
} finally {
  await rm(folder, { recursive: true, force: true });
  run("npx supabase db reset");
  run("node scripts/seed.mjs");
}
