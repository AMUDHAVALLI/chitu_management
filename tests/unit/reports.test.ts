import { describe, expect, it } from "vitest";
import { dashboard, pendingByPayer, type ReportBill } from "@/lib/reports";

const bill = (over: Partial<ReportBill>): ReportBill => ({
  group_id: "g", month_id: "m1", month_date: "2026-11-01", due_date: "2026-11-10", seat_id: "s1",
  member_name: "Asha", payer_id: "a", payer_name: "Asha",
  amount_paise: 1000, paid_paise: 0, balance_paise: 1000, ...over,
});

const bills = [
  bill({ paid_paise: 400, balance_paise: 600 }),
  bill({ month_id: "m2", month_date: "2026-12-01", due_date: "2026-12-31", paid_paise: 1000, balance_paise: 0 }),
  bill({ month_id: "m2", month_date: "2026-12-01", due_date: "2026-12-31", seat_id: "s2", member_name: "Bala" }),
];
const month = { group_id: "g", winner_seat_id: "s1", payout_paise: 5000, commission_paise: 100 };
const figures = dashboard(
  "2026-12-24",
  [{ id: "g", name: "Group", seat_count: 4 }],
  [
    { ...month, id: "m1", month_number: 1, month_date: "2026-11-01" },
    { ...month, id: "m2", month_number: 2, month_date: "2026-12-01", winner_seat_id: "s2", commission_paise: 150 },
  ],
  bills,
  [
    { month_id: "m1", amount_paise: 5000, cancelled_at: null },
    { month_id: "m2", amount_paise: 2000, cancelled_at: null },
    { month_id: "m2", amount_paise: 3000, cancelled_at: "2026-12-02" },
  ],
);

describe("dashboard", () => {
  it("separates this month from all months", () => {
    expect(figures.thisMonth).toEqual({ billedPaise: 2000, collectedPaise: 1000, pendingPaise: 1000 });
    expect(figures.pendingPaise).toBe(1600);
    expect(figures.overduePaise).toBe(600); // December is not yet due
  });

  it("lists payouts still owed, ignoring cancelled ones", () => {
    expect(figures.payoutsDue).toMatchObject([{ monthId: "m2", winner: "Bala", leftPaise: 3000 }]);
  });

  it("adds up commission and each group", () => {
    expect(figures.commissionThisMonthPaise).toBe(150);
    expect(figures.commissionTotalPaise).toBe(250);
    expect(figures.groups[0]).toMatchObject({ held: 2, billedPaise: 3000, collectedPaise: 1400, pendingPaise: 1600 });
  });

  it("every group's collected plus pending equals its bills", () => {
    for (const g of figures.groups) expect(g.collectedPaise + g.pendingPaise).toBe(g.billedPaise);
  });
});

describe("pending list", () => {
  it("groups unpaid bills under the payer", () => {
    const list = pendingByPayer([...bills, bill({ payer_id: "b", payer_name: "Bala", balance_paise: 5 })]);
    expect(list.map((p) => [p.name, p.totalPaise, p.bills.length])).toEqual([["Asha", 1600, 2], ["Bala", 5, 1]]);
  });
});
