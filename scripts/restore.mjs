// Loads a backup into an EMPTY database that already has the tables.
// Usage: node --env-file=.env.hosted scripts/restore.mjs chitu-backup-2027-01-31.json.gz
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { adminClient, dbClient, env } from "./lib.mjs";

const file = process.argv[2];
if (!file) throw new Error("Give the backup file: node scripts/restore.mjs <file.json.gz>");
const backup = JSON.parse(gunzipSync(await readFile(file)).toString("utf8"));
if (backup.format !== 1) throw new Error("This is not a backup this script understands.");

const password = env("RESTORE_PASSWORD");
if (password.length < 8) throw new Error("RESTORE_PASSWORD must be at least 8 characters.");

const db = dbClient();
await db.connect();
const admin = adminClient();
const created = [];

try {
  const used = await db.query(
    "select (select count(*) from public.profiles) + (select count(*) from public.members) + (select count(*) from public.groups) as n",
  );
  if (Number(used.rows[0].n) !== 0) {
    throw new Error("The database is not empty. Restore only into a new, empty project.");
  }

  // Accounts keep their ids, so every "entered by" still points at the right person.
  for (const user of backup.users) {
    const result = await admin.auth.admin.createUser({ id: user.id, email: user.email, password, email_confirm: true });
    if (result.error) throw new Error(`Could not create ${user.email}: ${result.error.message}`);
    created.push(user.id);
  }

  await db.query("begin");
  // Triggers and foreign keys are off while the rows go back exactly as they were.
  await db.query("set local session_replication_role = replica");
  await db.query("delete from public.settings");
  // Backups made before these columns existed do not carry them.
  (backup.tables.members ?? []).forEach((row, i) => (row.member_no ??= i + 1));
  for (const row of backup.tables.settings ?? []) row.sms_enabled ??= false;
  for (const [table, rows] of Object.entries(backup.tables)) {
    if (!/^[a-z_]+$/.test(table)) throw new Error(`Unexpected table ${table}`);
    const identity = table === "change_log" || table === "members" ? "overriding system value" : "";
    await db.query(
      `insert into public.${table} ${identity} select * from jsonb_populate_recordset(null::public.${table}, $1::jsonb)`,
      [JSON.stringify(rows)],
    );
  }
  await db.query(
    "select setval(pg_get_serial_sequence('public.change_log', 'id'), coalesce(max(id), 1)) from public.change_log",
  );

  await db.query(
    "select setval(pg_get_serial_sequence('public.members', 'member_no'), coalesce(max(member_no), 0) + 1, false) from public.members",
  );

  // Nothing is kept unless the counts and the money match the backup.
  for (const [table, rows] of Object.entries(backup.tables)) {
    const found = await db.query(`select count(*) as n from public.${table}`);
    if (Number(found.rows[0].n) !== rows.length) throw new Error(`${table}: row count does not match`);
  }
  const money = await db.query(`select
    (select coalesce(sum(amount_paise), 0) from public.bills) as billed_paise,
    (select coalesce(sum(p.amount_paise), 0) from public.payments p
      join public.receipts r on r.id = p.receipt_id where r.cancelled_at is null) as paid_paise,
    (select coalesce(sum(amount_paise), 0) from public.payouts where cancelled_at is null) as payout_paise`);
  for (const [key, expected] of Object.entries(backup.checks)) {
    if (String(money.rows[0][key]) !== String(expected)) throw new Error(`${key} does not match the backup`);
  }
  await db.query("commit");

  console.log(`Restored the backup of ${backup.exported_at}.`);
  console.log(`${backup.users.length} accounts were created with RESTORE_PASSWORD. Change each password now.`);
} catch (error) {
  await db.query("rollback").catch(() => {});
  for (const id of created) await admin.auth.admin.deleteUser(id);
  console.error(`Nothing was restored: ${error.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
