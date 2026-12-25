import { describe, expect, it } from "vitest";
import {
  calculateAuction,
  calculateCompanyMonth,
  rateForMonth,
  type GroupTerms,
} from "@/lib/calc/chit";
import { CALCULATION_TABLE } from "../fixtures/calculation-table";

const terms = (chit: number, seats: number, over: Partial<GroupTerms> = {}): GroupTerms => ({
  chitValuePaise: chit * 100,
  seatCount: seats,
  rounding: "keep_paise",
  roundingUnitPaise: 100,
  ...over,
});

function figuresOf(t: GroupTerms, bps: number, auctionPaise: number) {
  const result = calculateAuction(t, bps, auctionPaise);
  if (!result.ok) throw new Error(result.error);
  return result.figures;
}

describe("required calculation table (keep paise)", () => {
  it.each(CALCULATION_TABLE)("$chit / $seats seats, auction $auction", (row) => {
    const f = figuresOf(terms(row.chit, row.seats), row.bps, row.auction * 100);
    expect(f.payoutPaise).toBe(row.payout * 100);
    expect(f.duePaise).toBe(row.due);
    expect(f.kasirPaise).toBe(row.kasir);
    expect(f.roundingDiffPaise).toBe(0);
  });

  it("company month: full payout, full instalment, no kasir", () => {
    expect(calculateCompanyMonth(terms(200000, 25))).toEqual({
      fullInstalmentPaise: 800000,
      commissionPaise: 0,
      payoutPaise: 20000000,
      duePaise: 800000,
      kasirPaise: 0,
      roundingDiffPaise: 0,
    });
  });
});

describe("auction limits", () => {
  const t = terms(50000, 20);

  it("refuses an amount below the commission", () => {
    expect(calculateAuction(t, 300, 149999)).toMatchObject({ ok: false, error: "below_commission" });
  });

  it("refuses an amount equal to or above the chit value", () => {
    expect(calculateAuction(t, 300, 5000000)).toMatchObject({ ok: false, error: "not_below_chit_value" });
    expect(calculateAuction(t, 300, 5000100)).toMatchObject({ ok: false, error: "not_below_chit_value" });
  });

  it("accepts one paisa below the chit value", () => {
    expect(calculateAuction(t, 300, 4999999)).toMatchObject({ ok: true });
  });

  it("refuses fractional paise", () => {
    expect(() => calculateAuction(t, 300, 150000.5)).toThrow(RangeError);
  });
});

describe("rounding", () => {
  // ₹1,00,000 over 30 seats: full instalment is ₹3,333.333...
  it("keep paise goes to the nearest paisa and shows the difference", () => {
    const f = calculateCompanyMonth(terms(100000, 30));
    expect(f.duePaise).toBe(333333);
    expect(f.kasirPaise).toBe(0);
    expect(f.roundingDiffPaise).toBe(-10);
  });

  it("round up goes to the next whole rupee", () => {
    const f = calculateCompanyMonth(terms(100000, 30, { rounding: "round_up" }));
    expect(f.duePaise).toBe(333400);
    expect(f.roundingDiffPaise).toBe(2000);
  });

  it("round down drops to the whole rupee", () => {
    const f = calculateCompanyMonth(terms(100000, 30, { rounding: "round_down" }));
    expect(f.duePaise).toBe(333300);
    expect(f.roundingDiffPaise).toBe(-1000);
  });

  it("rounding changes nothing when the due is already whole", () => {
    for (const rounding of ["round_up", "round_down"] as const) {
      const f = figuresOf(terms(200000, 25, { rounding }), 300, 1850000);
      expect(f.duePaise).toBe(750000);
      expect(f.roundingDiffPaise).toBe(0);
    }
  });

  it("applies to a due that has paise", () => {
    expect(figuresOf(terms(50000, 20, { rounding: "round_up" }), 300, 155000).duePaise).toBe(249800);
    expect(figuresOf(terms(50000, 20, { rounding: "round_down" }), 300, 155000).duePaise).toBe(249700);
  });
});

describe("commission rate by month", () => {
  const rates = [
    { fromMonthNumber: 1, rateBps: 300 },
    { fromMonthNumber: 7, rateBps: 200 },
  ];

  it.each([
    [1, 300],
    [6, 300],
    [7, 200],
    [20, 200],
  ])("month %i uses %i bps", (month, bps) => {
    expect(rateForMonth(rates, month)).toBe(bps);
  });

  it("has no rate before the first one", () => {
    expect(rateForMonth([{ fromMonthNumber: 3, rateBps: 300 }], 2)).toBeNull();
  });
});
