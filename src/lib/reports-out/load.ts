import "server-only";
import { fetchBills, type Bill } from "@/lib/bills";
import { todayIST } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { fetchAll } from "@/lib/fetch-all";
import { createClient } from "@/lib/supabase/server";
import { commissionReport, memberReport, monthReport, pendingReport, type Report } from "./model";

const uuid = (value: string | null) => (value && /^[0-9a-f-]{36}$/.test(value) ? value : "");
const month = (value: string | null) => (value && /^\d{4}-\d{2}$/.test(value) ? value : "");

/** Reads what a report needs, as the signed-in owner. Null if it does not exist. */
export async function loadReport(kind: string, query: URLSearchParams): Promise<Report | null> {
  const supabase = await createClient();
  const today = todayIST();

  if (kind === "pending") {
    const [bills, members] = await Promise.all([
      fetchBills(supabase, { groupId: uuid(query.get("group")) || undefined }),
      fetchAll((a, b) => supabase.from("members").select("id, member_no, phone").order("id").range(a, b)),
    ]);
    return pendingReport(
      bills,
      new Map(members.map((m) => [m.id, m.phone])),
      new Map(members.map((m) => [m.id, t.members.code(m.member_no)])),
      today,
    );
  }

  if (kind === "month") {
    const id = uuid(query.get("month"));
    if (!id) return null;
    const { data: row } = await supabase.from("months").select("*, groups!months_group_id_fkey(name)").eq("id", id).maybeSingle();
    if (!row) return null;
    const [bills, payouts] = await Promise.all([
      fetchBills(supabase, { monthId: id }),
      supabase.from("payouts").select("amount_paise").eq("month_id", id).is("cancelled_at", null),
    ]);
    if (payouts.error) throw new Error(payouts.error.message);
    const winner = bills.find((b) => b.seat_id === row.winner_seat_id);
    return monthReport(
      row.groups.name,
      row,
      winner ? `${winner.seat_number}. ${winner.member_name}` : "",
      payouts.data.reduce((s, p) => s + p.amount_paise, 0),
      bills,
    );
  }

  if (kind === "commission") {
    const [groups, months] = await Promise.all([
      fetchAll((a, b) => supabase.from("groups").select("id, name").order("id").range(a, b)),
      fetchAll((a, b) => supabase.from("months").select("*").order("id").range(a, b)),
    ]);
    return commissionReport(groups, months, month(query.get("from")), month(query.get("to")));
  }

  if (kind === "member") {
    const id = uuid(query.get("member"));
    if (!id) return null;
    const { data: member } = await supabase.from("members").select("id, member_no, name").eq("id", id).maybeSingle();
    if (!member) return null;
    const bills = await fetchBills(supabase, { partyId: id });
    const payments = [];
    for (let i = 0; i < bills.length; i += 100) {
      const chunk = bills.slice(i, i + 100).map((b) => b.id);
      const rows = await fetchAll((a, b) =>
        supabase.from("payments").select("bill_id, amount_paise, receipts!inner(paid_on, mode, reference, cancelled_at)")
          .in("bill_id", chunk).is("receipts.cancelled_at", null).order("id").range(a, b),
      );
      payments.push(...rows.map((r) => ({ bill_id: r.bill_id, amount_paise: r.amount_paise, ...r.receipts })));
    }
    return memberReport(member, bills, payments, await winsOf(supabase, bills, id), today);
  }

  return null;
}

async function winsOf(supabase: Awaited<ReturnType<typeof createClient>>, bills: Bill[], memberId: string) {
  const own = new Map(bills.filter((b) => b.member_id === memberId).map((b) => [`${b.month_id}:${b.seat_id}`, b]));
  const ids = [...new Set([...own.values()].map((b) => b.month_id))];
  const wins = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const months = await fetchAll((a, b) =>
      supabase.from("months").select("id, winner_seat_id, month_date, payout_paise").in("id", chunk)
        .order("month_date").order("id").range(a, b),
    );
    for (const m of months) {
      const bill = own.get(`${m.id}:${m.winner_seat_id}`);
      if (bill) {
        wins.push({ group_name: bill.group_name, seat_number: bill.seat_number, month_date: m.month_date, payout_paise: m.payout_paise });
      }
    }
  }
  return wins;
}
