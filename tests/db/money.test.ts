import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, signedInUser, type Client } from "./helpers";

let owner: Client;
let collector: Client;
let collectorId: string;

beforeAll(async () => {
  owner = (await signedInUser("owner")).client;
  const c = await signedInUser("collector");
  [collector, collectorId] = [c.client, c.id];
});

function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

/** A ₹50,000 group of 4 seats: member A holds seats 1 and 2, B seat 3, C seat 4. */
async function makeGroup(companyMonth: number | null = 2) {
  const members = must(
    await owner.from("members").insert([{ name: "Test A" }, { name: "Test B" }, { name: "Test C" }])
      .select("id, name"),
  );
  const [a, b, c] = ["Test A", "Test B", "Test C"].map((n) => members.find((m) => m.name === n)!.id);
  const group = must(
    await owner.rpc("create_group", {
      p_name: "Money test", p_chit_value_paise: 5000000, p_seat_count: 4,
      p_start_month: "2026-01-01", p_due_day: 31, p_rounding: "keep_paise",
      p_rate_bps: 300, p_company_month_number: companyMonth ?? undefined,
    }),
  );
  const seats = must(
    await owner.from("seats").select("id").eq("group_id", group).order("seat_number"),
  ).map((s) => s.id);
  must(await owner.rpc("assign_seats", { p_group: group, p_member: a, p_count: 2 }));
  must(await owner.rpc("assign_seats", { p_group: group, p_member: b, p_count: 1 }));
  must(await owner.rpc("assign_seats", { p_group: group, p_member: c, p_count: 1 }));
  if (companyMonth) {
    must(await owner.from("groups").update({ company_seat_id: seats[3] }).eq("id", group).select());
  }
  return { group, seats, a, b, c };
}
type Group = Awaited<ReturnType<typeof makeGroup>>;

// ₹50,000, 4 seats, 3%: auction ₹9,500 -> payout ₹40,500, due ₹10,500.
const AUCTION = 950000;
const DUE = 1050000;

const confirm = (g: Group, month: number, seat: number, auction: number | null, due: number) =>
  owner.rpc("confirm_month", {
    p_group: g.group, p_month_number: month, p_winner_seat: g.seats[seat],
    p_auction_paise: auction as number, p_expected_due_paise: due,
  });

const billsOf = async (monthId: string) =>
  must(await owner.from("bill_status").select("*").eq("month_id", monthId).order("seat_number"));

const pay = (
  client: Client, allocations: [string | null, number][], requestId = randomUUID(), date = "2026-01-05",
) =>
  client.rpc("record_receipt", {
    p_request_id: requestId,
    p_allocations: allocations.map(([bill_id, amount_paise]) => ({ bill_id, amount_paise })),
    p_paid_on: date,
    p_mode: "cash",
  });

const payout = (monthId: string, amount: number) =>
  owner.rpc("record_payout", {
    p_request_id: randomUUID(), p_month: monthId, p_amount_paise: amount,
    p_paid_on: "2026-01-20", p_mode: "bank",
  });

const totals = async (groupId: string) =>
  must(await owner.from("group_totals").select("*").eq("group_id", groupId).single());

describe("confirming a month", () => {
  it("creates the month and one bill per seat together", async () => {
    const g = await makeGroup();
    const month = must(await confirm(g, 1, 0, AUCTION, DUE));
    const row = must(await owner.from("months").select("*").eq("id", month).single());
    expect(row).toMatchObject({
      type: "auction", payout_paise: 4050000, commission_paise: 150000, due_paise: DUE,
      kasir_paise: 200000, month_date: "2026-01-01", due_date: "2026-01-31", status: "open",
    });
    const bills = await billsOf(month);
    expect(bills.map((b) => b.amount_paise)).toEqual([DUE, DUE, DUE, DUE]);
    expect(await totals(g.group)).toMatchObject({ billed_paise: 4 * DUE, pending_paise: 4 * DUE });
    expect(must(await owner.from("groups").select("status").eq("id", g.group).single()).status).toBe("active");
  });

  it("saves nothing if the screen and the database disagree", async () => {
    const g = await makeGroup();
    expect((await confirm(g, 1, 0, AUCTION, DUE + 1)).error?.message).toBe("DUE_MISMATCH");
    expect(must(await owner.from("months").select("id").eq("group_id", g.group))).toEqual([]);
  });

  it("enforces order, one win per seat, the company month and full seats", async () => {
    const g = await makeGroup();
    expect((await confirm(g, 2, 3, null, 1250000)).error?.message).toBe("WRONG_MONTH");
    expect((await confirm(g, 1, 3, AUCTION, DUE)).error?.message).toBe("COMPANY_SEAT_RESERVED");
    must(await confirm(g, 1, 0, AUCTION, DUE));
    expect((await confirm(g, 2, 1, AUCTION, DUE)).error?.message).toBe("COMPANY_MONTH");

    // February due day 31 becomes the 28th.
    const company = must(await confirm(g, 2, 3, null, 1250000));
    expect(must(await owner.from("months").select("*").eq("id", company).single())).toMatchObject({
      type: "company", payout_paise: 5000000, commission_paise: 0, kasir_paise: 0, due_date: "2026-02-28",
    });
    expect((await confirm(g, 3, 0, AUCTION, DUE)).error?.message).toBe("ALREADY_WON");

    const empty = await owner.rpc("create_group", {
      p_name: "Empty", p_chit_value_paise: 100000, p_seat_count: 2, p_start_month: "2026-01-01",
      p_due_day: 1, p_rounding: "keep_paise", p_rate_bps: 300,
    });
    const seat = must(await owner.from("seats").select("id").eq("group_id", must(empty)).limit(1))[0].id;
    const refused = await owner.rpc("confirm_month", {
      p_group: must(empty), p_month_number: 1, p_winner_seat: seat,
      p_auction_paise: 5000, p_expected_due_paise: 1,
    });
    expect(refused.error?.message).toBe("SEATS_EMPTY");
  });
});

describe("payments", () => {
  it("moves a bill from pending to part-paid to paid, and totals always add up", async () => {
    const g = await makeGroup();
    const [first] = await billsOf(must(await confirm(g, 1, 0, AUCTION, DUE)));
    must(await pay(owner, [[first.id, 400000]]));
    let bill = (await billsOf(first.month_id!))[0];
    expect(bill).toMatchObject({ status: "part_paid", paid_paise: 400000, balance_paise: 650000 });
    must(await pay(owner, [[first.id, 650000]]));
    bill = (await billsOf(first.month_id!))[0];
    expect(bill).toMatchObject({ status: "paid", balance_paise: 0 });
    const t = await totals(g.group);
    expect(t.collected_paise! + t.pending_paise!).toBe(t.billed_paise);
    expect(t.collected_paise).toBe(DUE);
  });

  it("refuses overpayment, zero, future dates and two members at once", async () => {
    const g = await makeGroup();
    const bills = await billsOf(must(await confirm(g, 1, 0, AUCTION, DUE)));
    expect((await pay(owner, [[bills[0].id, DUE + 1]])).error?.message).toBe("MORE_THAN_DUE");
    expect((await pay(owner, [[bills[0].id, 0]])).error?.message).toBe("BAD_AMOUNT");
    expect((await pay(owner, [[bills[0].id, 1]], randomUUID(), "2099-01-01")).error?.message).toBe("FUTURE_DATE");
    expect((await pay(owner, [[bills[0].id, 1], [bills[2].id, 1]])).error?.message).toBe("DIFFERENT_MEMBERS");
    expect((await pay(owner, [[bills[0].id, 1], [bills[0].id, 1]])).error).not.toBeNull();
    expect((await totals(g.group)).collected_paise).toBe(0);
  });

  it("splits one payment across a member's bills, including ones they pay for", async () => {
    const g = await makeGroup();
    must(await owner.from("seats").update({ collected_through: g.a }).eq("id", g.seats[2]).select());
    const bills = await billsOf(must(await confirm(g, 1, 0, AUCTION, DUE)));
    const receipt = must(await pay(owner, [[bills[0].id, DUE], [bills[1].id, DUE], [bills[2].id, 500000]]));
    expect(must(await owner.from("receipts").select("amount_paise").eq("id", receipt).single()).amount_paise)
      .toBe(2 * DUE + 500000);
    expect((await totals(g.group)).collected_paise).toBe(2 * DUE + 500000);
  });

  it("records a double tap once", async () => {
    const g = await makeGroup();
    const [first] = await billsOf(must(await confirm(g, 1, 0, AUCTION, DUE)));
    const id = randomUUID();
    const [one, two] = await Promise.all([pay(owner, [[first.id, 100000]], id), pay(owner, [[first.id, 100000]], id)]);
    expect(must(one)).toBe(must(two));
    expect((await totals(g.group)).collected_paise).toBe(100000);
    expect((await pay(owner, [[first.id, 200000]], id)).error?.message).toBe("DUPLICATE_REQUEST");
  });

  it("never lets two payments at once exceed the bill", async () => {
    const g = await makeGroup();
    const [first] = await billsOf(must(await confirm(g, 1, 0, AUCTION, DUE)));
    const results = await Promise.all([pay(owner, [[first.id, DUE]]), pay(owner, [[first.id, DUE]])]);
    expect(results.filter((r) => r.error).map((r) => r.error!.message)).toEqual(["MORE_THAN_DUE"]);
    expect((await totals(g.group)).collected_paise).toBe(DUE);
  });

  it("cancels with a reason instead of deleting", async () => {
    const g = await makeGroup();
    const [first] = await billsOf(must(await confirm(g, 1, 0, AUCTION, DUE)));
    const receipt = must(await pay(owner, [[first.id, DUE]]));
    expect((await owner.rpc("cancel_receipt", { p_receipt: receipt, p_reason: " " })).error?.message)
      .toBe("REASON_REQUIRED");
    expect((await owner.from("receipts").delete().eq("id", receipt)).error?.code).toBe("42501");
    // Not even the server's secret key can delete a payment.
    expect((await admin.from("payments").delete().eq("receipt_id", receipt)).error?.message).toBe("NEVER_DELETE");
    must(await owner.rpc("cancel_receipt", { p_receipt: receipt, p_reason: "entered twice" }));
    expect((await totals(g.group)).collected_paise).toBe(0);
    const log = must(await owner.from("change_log").select("*").eq("record_id", receipt).eq("action", "update"));
    expect(log).toMatchObject([{ reason: "entered twice", table_name: "receipts" }]);
    expect(log[0].user_id).not.toBeNull();
  });

  it("cannot be written directly", async () => {
    for (const table of ["months", "bills", "receipts", "payments", "payouts", "change_log"] as const) {
      const { error } = await owner.from(table).insert({} as never);
      expect(error?.code, table).toBe("42501");
    }
  });
});

describe("payouts, closing and correcting", () => {
  it("closes only when the payout is paid, and then locks", async () => {
    const g = await makeGroup();
    const month = must(await confirm(g, 1, 0, AUCTION, DUE));
    const [first] = await billsOf(month);
    must(await payout(month, 4000000));
    expect((await payout(month, 50001)).error?.message).toBe("MORE_THAN_PAYOUT");
    expect((await owner.rpc("close_month", { p_month: month })).error?.message).toBe("PAYOUT_NOT_PAID");
    const last = must(await payout(month, 50000));
    must(await owner.rpc("close_month", { p_month: month }));

    expect((await payout(month, 1)).error?.message).toBe("MONTH_CLOSED");
    expect((await owner.rpc("cancel_payout", { p_payout: last, p_reason: "x" })).error?.message).toBe("MONTH_CLOSED");
    const correction = { p_month: month, p_winner_seat: g.seats[0], p_auction_paise: AUCTION, p_expected_due_paise: DUE, p_reason: "x" };
    expect((await owner.rpc("correct_month", correction)).error?.message).toBe("MONTH_CLOSED");
    // Late payments are still accepted.
    must(await pay(owner, [[first.id, DUE]]));

    expect((await owner.rpc("reopen_month", { p_month: month, p_reason: "" })).error?.message).toBe("REASON_REQUIRED");
    must(await owner.rpc("reopen_month", { p_month: month, p_reason: "wrong amount" }));
    must(await owner.rpc("cancel_payout", { p_payout: last, p_reason: "wrong amount" }));
  });

  it("corrects a month, unless more was already paid than the new due", async () => {
    const g = await makeGroup();
    const month = must(await confirm(g, 1, 0, AUCTION, DUE));
    const [first] = await billsOf(month);
    const receipt = must(await pay(owner, [[first.id, DUE]]));
    // Auction ₹13,500 gives a lower due of ₹9,500.
    const fix = { p_month: month, p_winner_seat: g.seats[1], p_auction_paise: 1350000, p_expected_due_paise: 950000, p_reason: "misheard" };
    expect((await owner.rpc("correct_month", fix)).error?.message).toBe("PAID_MORE_THAN_NEW_DUE");
    must(await owner.rpc("cancel_receipt", { p_receipt: receipt, p_reason: "redo" }));
    must(await owner.rpc("correct_month", fix));
    expect((await billsOf(month)).map((b) => b.amount_paise)).toEqual([950000, 950000, 950000, 950000]);
    const log = must(await owner.from("change_log").select("*").eq("record_id", month).eq("action", "update"));
    expect(log[0]).toMatchObject({ reason: "misheard" });
    expect(log[0].old_value).toMatchObject({ due_paise: DUE });
    expect(log[0].new_value).toMatchObject({ due_paise: 950000 });
  });

  it("completes the group when every month is closed", async () => {
    const g = await makeGroup(null);
    for (let n = 1; n <= 4; n++) {
      const month = must(await confirm(g, n, n - 1, AUCTION, DUE));
      must(await payout(month, 4050000));
      must(await owner.rpc("close_month", { p_month: month }));
    }
    expect(must(await owner.from("groups").select("status").eq("id", g.group).single()).status).toBe("completed");
    expect((await totals(g.group)).billed_paise).toBe(16 * DUE);
  });
});

describe("seat transfer", () => {
  it("needs a reason once months exist and leaves old bills with the old member", async () => {
    const g = await makeGroup();
    const month = must(await confirm(g, 1, 0, AUCTION, DUE));
    const direct = await owner.from("seats").update({ member_id: g.c }).eq("id", g.seats[2]).select();
    expect(direct.error?.message).toBe("TRANSFER_NEEDS_REASON");
    must(await owner.rpc("transfer_seat", {
      p_seat: g.seats[2], p_member: g.c, p_collected_through: null as never, p_reason: "B left",
    }));
    expect((await billsOf(month))[2].member_id).toBe(g.b);
  });
});

describe("collector", () => {
  it("records only for assigned seats and cannot do owner actions", async () => {
    const g = await makeGroup();
    must(await owner.from("seats").update({ collector_id: collectorId }).eq("id", g.seats[0]).select());
    const month = must(await confirm(g, 1, 0, AUCTION, DUE));
    const bills = await billsOf(month);

    const visible = must(await collector.from("bill_status").select("id").eq("group_id", g.group));
    expect(visible).toEqual([{ id: bills[0].id }]);
    expect((await pay(collector, [[bills[1].id, 1]])).error?.message).toBe("NOT_ALLOWED");
    const receipt = must(await pay(collector, [[bills[0].id, 100000]]));
    expect(must(await collector.from("bill_status").select("paid_paise").eq("id", bills[0].id!).single()).paid_paise)
      .toBe(100000);

    for (const attempt of [
      collector.rpc("cancel_receipt", { p_receipt: receipt, p_reason: "x" }),
      collector.rpc("close_month", { p_month: month }),
      collector.rpc("record_payout", { p_request_id: randomUUID(), p_month: month, p_amount_paise: 1, p_paid_on: "2026-01-20", p_mode: "cash" }),
      collector.rpc("confirm_month", { p_group: g.group, p_month_number: 2, p_winner_seat: g.seats[3], p_auction_paise: null as never, p_expected_due_paise: 1250000 }),
    ]) {
      expect((await attempt).error?.message).toBe("OWNER_ONLY");
    }
    expect((await collector.from("payouts").select("*")).data).toEqual([]);
    expect((await collector.from("change_log").select("*")).data).toEqual([]);
  });
});
