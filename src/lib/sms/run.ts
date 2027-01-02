/** Sends one round of reminders and keeps the record of it. Runs on the server only. */
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatINR } from "@/lib/calc/money";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { pendingByPayer, type ReportBill } from "@/lib/reports";
import type { Database } from "@/lib/supabase/database.types";
import { sendSms, smsStatus, type GatewayConfig } from "./gateway";
import { dueRound } from "./schedule";

type Client = SupabaseClient<Database>;

const smsText = (name: string, paise: number, appUrl: string, token: string | undefined) =>
  t.sms.message(
    name,
    formatINR(paise).replace("₹", "Rs "),
    `${appUrl.replace(/\/$/, "")}/bill/${token}`,
  );

/** Gives each of these members a bill link if they have none yet. */
async function ensureLinks(db: Client, ids: string[]): Promise<void> {
  const links = await db.from("member_bill_links").upsert(
    ids.map((member_id) => ({ member_id, token: randomBytes(32).toString("base64url") })),
    { onConflict: "member_id", ignoreDuplicates: true },
  );
  if (links.error) throw new Error(links.error.message);
}

/**
 * The owner's "send now": one SMS to one person for everything they have pending,
 * whether the timer is on or off. `db` must be the service role client.
 */
export async function sendNow(
  db: Client,
  config: GatewayConfig,
  appUrl: string,
  memberId: string,
  today: string,
): Promise<{ error?: string }> {
  const bills = await fetchAll<ReportBill>(
    (from, to) =>
      db
        .from("bill_status")
        .select("*")
        .eq("payer_id", memberId)
        .gt("balance_paise", 0)
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: ReportBill[] | null; error: { message: string } | null }>,
  );
  const [payer] = pendingByPayer(bills);
  if (!payer) return { error: t.sms.nothingPending };
  const member = await db.from("members").select("phone").eq("id", memberId).single();
  if (member.error) throw new Error(member.error.message);
  if (!member.data.phone) return { error: t.sms.noPhone };
  await ensureLinks(db, [memberId]);
  const link = await db.from("member_bill_links").select("token").eq("member_id", memberId).single();
  if (link.error) throw new Error(link.error.message);

  const row = await db
    .from("sms_reminders")
    .insert({ run_date: today, member_id: memberId, amount_paise: payer.totalPaise })
    .select("id")
    .single();
  if (row.error) throw new Error(row.error.message);
  let error: string | null = null;
  try {
    await sendSms(config, {
      id: row.data.id,
      mobile: member.data.phone,
      text: smsText(payer.name, payer.totalPaise, appUrl, link.data.token),
      // A phone that is switched off should not send this hours later.
      validUntil: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      urgent: true,
    });
  } catch (problem) {
    error = problem instanceof Error ? problem.message : String(problem);
  }
  const saved = await db.from("sms_reminders").update({ status: error ? "failed" : "queued", error }).eq("id", row.data.id);
  if (saved.error) throw new Error(saved.error.message);
  return error ? { error } : {};
}

export type RunResult =
  | { skipped: "not_time" | "switched_off" }
  | { skipped?: never; queued: number; failed: number };

/** Asks the gateway how earlier messages went. A message it cannot report on stays as it was. */
export async function refreshStatuses(db: Client, config: GatewayConfig): Promise<void> {
  const open = await db
    .from("sms_reminders")
    .select("id, status")
    .in("status", ["queued", "sent"])
    .order("created_at", { ascending: false })
    .limit(100);
  if (open.error) throw new Error(open.error.message);
  for (const row of open.data) {
    const status = await smsStatus(config, row.id).catch(() => row.status);
    if (status !== row.status) {
      const saved = await db.from("sms_reminders").update({ status }).eq("id", row.id);
      if (saved.error) throw new Error(saved.error.message);
    }
  }
}

/**
 * One SMS to each person who owes money that is already due. `db` must be the service
 * role client, because the timer has no signed-in user.
 */
export async function runReminders(
  db: Client,
  config: GatewayConfig,
  appUrl: string,
  now = new Date(),
): Promise<RunResult> {
  const round = dueRound(now);
  if (!round) return { skipped: "not_time" };
  const settings = await db.from("settings").select("sms_enabled").single();
  if (settings.error) throw new Error(settings.error.message);
  if (!settings.data.sms_enabled) return { skipped: "switched_off" };

  await refreshStatuses(db, config);

  const bills = await fetchAll<ReportBill>(
    (from, to) =>
      db
        .from("bill_status")
        .select("*")
        .gt("balance_paise", 0)
        .lte("due_date", round.date)
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: ReportBill[] | null; error: { message: string } | null }>,
  );
  const payers = pendingByPayer(bills);
  if (payers.length === 0) return { queued: 0, failed: 0 };
  const ids = payers.map((p) => p.id);

  await ensureLinks(db, ids);

  const [members, tokens] = await Promise.all([
    fetchAll((a, b) => db.from("members").select("id, phone").order("id").range(a, b)),
    fetchAll((a, b) => db.from("member_bill_links").select("member_id, token").order("member_id").range(a, b)),
  ]);
  const phoneOf = new Map(members.map((m) => [m.id, m.phone]));
  const tokenOf = new Map(tokens.map((l) => [l.member_id, l.token]));

  // Claim the rows first: whoever is already in this round is not messaged again.
  const claimed = await db
    .from("sms_reminders")
    .upsert(
      payers.map((p) => ({ run_date: round.date, slot: round.slot, member_id: p.id, amount_paise: p.totalPaise })),
      { onConflict: "run_date,slot,member_id", ignoreDuplicates: true },
    )
    .select("id, member_id");
  if (claimed.error) throw new Error(claimed.error.message);

  const payerOf = new Map(payers.map((p) => [p.id, p]));
  let queued = 0;
  let failed = 0;
  for (const row of claimed.data) {
    const payer = payerOf.get(row.member_id)!;
    const phone = phoneOf.get(row.member_id);
    let error: string | null = null;
    try {
      if (!phone) throw new Error(t.sms.noPhone);
      const text = smsText(payer.name, payer.totalPaise, appUrl, tokenOf.get(row.member_id));
      await sendSms(config, { id: row.id, mobile: phone, text, validUntil: round.validUntil });
      queued++;
    } catch (problem) {
      error = problem instanceof Error ? problem.message : String(problem);
      failed++;
    }
    const saved = await db.from("sms_reminders").update({ status: error ? "failed" : "queued", error }).eq("id", row.id);
    if (saved.error) throw new Error(saved.error.message);
  }
  return { queued, failed };
}
