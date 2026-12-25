/** Figures for the dashboard and pending list, worked out from bills, months and payouts. */
export type ReportBill = {
  group_id: string;
  month_id: string;
  month_date: string;
  due_date: string;
  seat_id: string;
  member_name: string;
  payer_id: string;
  payer_name: string;
  amount_paise: number;
  paid_paise: number;
  balance_paise: number;
};
export type ReportMonth = {
  id: string;
  group_id: string;
  month_number: number;
  month_date: string;
  winner_seat_id: string;
  payout_paise: number;
  commission_paise: number;
};
export type ReportGroup = { id: string; name: string; seat_count: number };
export type ReportPayout = { month_id: string; amount_paise: number; cancelled_at: string | null };

const add = <T>(rows: T[], value: (row: T) => number) => rows.reduce((s, r) => s + value(r), 0);

export function totalsOf(bills: ReportBill[]) {
  return {
    billedPaise: add(bills, (b) => b.amount_paise),
    collectedPaise: add(bills, (b) => b.paid_paise),
    pendingPaise: add(bills, (b) => b.balance_paise),
  };
}

export function dashboard(
  today: string, // "YYYY-MM-DD" in India
  groups: ReportGroup[],
  months: ReportMonth[],
  bills: ReportBill[],
  payouts: ReportPayout[],
) {
  const thisMonth = (date: string) => date.slice(0, 7) === today.slice(0, 7);
  const paidOut = new Map<string, number>();
  for (const p of payouts) {
    if (!p.cancelled_at) paidOut.set(p.month_id, (paidOut.get(p.month_id) ?? 0) + p.amount_paise);
  }
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const winner = new Map(bills.map((b) => [`${b.month_id}:${b.seat_id}`, b.member_name]));

  return {
    thisMonth: totalsOf(bills.filter((b) => thisMonth(b.month_date))),
    pendingPaise: add(bills, (b) => b.balance_paise),
    overduePaise: add(bills.filter((b) => b.due_date < today), (b) => b.balance_paise),
    payoutsDue: months
      .map((m) => ({
        monthId: m.id,
        groupName: groupName.get(m.group_id) ?? "",
        monthNumber: m.month_number,
        monthDate: m.month_date,
        winner: winner.get(`${m.id}:${m.winner_seat_id}`) ?? "",
        leftPaise: m.payout_paise - (paidOut.get(m.id) ?? 0),
      }))
      .filter((p) => p.leftPaise > 0)
      .sort((a, b) => a.monthDate.localeCompare(b.monthDate)),
    commissionThisMonthPaise: add(months.filter((m) => thisMonth(m.month_date)), (m) => m.commission_paise),
    commissionTotalPaise: add(months, (m) => m.commission_paise),
    groups: groups.map((g) => ({
      ...g,
      held: months.filter((m) => m.group_id === g.id).length,
      ...totalsOf(bills.filter((b) => b.group_id === g.id)),
    })),
  };
}

/** Unpaid bills gathered under the person who pays them. */
export function pendingByPayer<B extends ReportBill>(bills: B[]) {
  const payers = new Map<string, { id: string; name: string; totalPaise: number; bills: B[] }>();
  for (const bill of bills) {
    if (bill.balance_paise <= 0) continue;
    const entry = payers.get(bill.payer_id) ?? { id: bill.payer_id, name: bill.payer_name, totalPaise: 0, bills: [] };
    entry.totalPaise += bill.balance_paise;
    entry.bills.push(bill);
    payers.set(bill.payer_id, entry);
  }
  return [...payers.values()].sort((a, b) => a.name.localeCompare(b.name));
}
