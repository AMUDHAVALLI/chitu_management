// Sets the database timer that calls the app at 9 AM and 8 PM India time.
// Usage: node --env-file=.env.hosted scripts/schedule-reminders.mjs
// Run it again after changing APP_URL or CRON_SECRET.
import pg from "pg";
import { env } from "./lib.mjs";

const url = `${env("APP_URL").replace(/\/$/, "")}/api/cron/reminders`;
const secret = env("CRON_SECRET");
if (secret.length < 32) throw new Error("CRON_SECRET must be at least 32 characters.");

const db = new pg.Client({ connectionString: env("DATABASE_URL") });
await db.connect();
try {
  await db.query("create extension if not exists pg_cron");
  await db.query("create extension if not exists pg_net");

  // The secret is kept encrypted in Vault, not in the text of the scheduled job.
  const found = await db.query("select id from vault.secrets where name = 'cron_secret'");
  if (found.rows[0]) await db.query("select vault.update_secret($1, $2)", [found.rows[0].id, secret]);
  else await db.query("select vault.create_secret($1, 'cron_secret')", [secret]);

  const command = `select net.http_post(
    url := ${pg.escapeLiteral(url)},
    headers := jsonb_build_object('authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000)`;
  // 03:30 and 14:30 UTC are 9 AM and 8 PM in India. The app picks the reminder day.
  await db.query("select cron.schedule('sms-morning', '30 3 28-30 * *', $1)", [command]);
  await db.query("select cron.schedule('sms-evening', '30 14 28-30 * *', $1)", [command]);
  console.log(`Scheduled: ${url} at 9 AM and 8 PM India time.`);
} finally {
  await db.end();
}
