import "server-only";
import { fetchAll } from "./fetch-all";
import type { Database } from "./supabase/database.types";
import type { createClient } from "./supabase/server";

type Receipt = Database["public"]["Tables"]["receipts"]["Row"];

export type BillStatus = "pending" | "part_paid" | "paid";

export type Bill = {
  id: string;
  group_id: string;
  group_name: string;
  month_id: string;
  month_number: number;
  month_date: string;
  due_date: string;
  seat_id: string;
  seat_number: number;
  member_no: number | null;
  member_seat: number | null;
  member_id: string;
  member_name: string;
  payer_id: string;
  payer_name: string;
  amount_paise: number;
  paid_paise: number;
  balance_paise: number;
  status: BillStatus;
};

type Client = Awaited<ReturnType<typeof createClient>>;
type Filter = { groupId?: string; monthId?: string; partyId?: string };

/** Every matching bill, oldest first. */
export function fetchBills(supabase: Client, filter: Filter = {}): Promise<Bill[]> {
  return fetchAll<Bill>((from, to) => {
    let query = supabase.from("bill_status").select("*");
    if (filter.groupId) query = query.eq("group_id", filter.groupId);
    if (filter.monthId) query = query.eq("month_id", filter.monthId);
    if (filter.partyId) query = query.or(`member_id.eq.${filter.partyId},payer_id.eq.${filter.partyId}`);
    return query
      .order("month_date")
      .order("group_name")
      .order("seat_number")
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: Bill[] | null; error: { message: string } | null }>;
  });
}

/** Payments touching any of these bills, newest first. */
export async function fetchReceipts(supabase: Client, billIds: string[]) {
  const found = new Map<string, Receipt & { applied_paise: number }>();
  // Asked for in chunks to keep the request address short.
  for (let i = 0; i < billIds.length; i += 100) {
    const chunk = billIds.slice(i, i + 100);
    const rows = await fetchAll((from, to) =>
      supabase.from("payments").select("amount_paise, receipts(*)").in("bill_id", chunk).order("id").range(from, to),
    );
    for (const row of rows) {
      const before = found.get(row.receipts.id)?.applied_paise ?? 0;
      found.set(row.receipts.id, { ...row.receipts, applied_paise: before + row.amount_paise });
    }
  }
  return [...found.values()].sort((a, b) => b.paid_on.localeCompare(a.paid_on));
}

export const sum = <T>(rows: T[], value: (row: T) => number) =>
  rows.reduce((total, row) => total + value(row), 0);
