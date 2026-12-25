import { assertPaise, MAX_PAISE, type Paise } from "./money";

export type Rounding = "keep_paise" | "round_up" | "round_down";

export type GroupTerms = {
  chitValuePaise: Paise;
  seatCount: number;
  rounding: Rounding;
  /** Unit for round_up / round_down, in paise. 100 = whole rupee. */
  roundingUnitPaise: Paise;
};

export type MonthFigures = {
  fullInstalmentPaise: Paise;
  commissionPaise: Paise;
  payoutPaise: Paise;
  duePaise: Paise;
  kasirPaise: Paise;
  /** due x seats - (payout + commission). Positive means collecting extra. */
  roundingDiffPaise: Paise;
};

export type AuctionError = "below_commission" | "not_below_chit_value";

export type AuctionResult =
  | { ok: true; figures: MonthFigures }
  | { ok: false; error: AuctionError; commissionPaise: Paise };

export type RateChange = { fromMonthNumber: number; rateBps: number };

/** a / b to the nearest whole number, halves up. BigInt keeps it exact. */
function divideNearest(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

/** total / seats as a per-seat amount, under the group's rounding rule. */
function perSeat(totalPaise: Paise, terms: GroupTerms): Paise {
  const total = BigInt(totalPaise);
  const seats = BigInt(terms.seatCount);
  if (terms.rounding === "keep_paise") return Number(divideNearest(total, seats));

  const step = seats * BigInt(terms.roundingUnitPaise);
  const units = terms.rounding === "round_up" ? (total + step - 1n) / step : total / step;
  return Number(units * BigInt(terms.roundingUnitPaise));
}

function checkTerms(terms: GroupTerms) {
  assertPaise(terms.chitValuePaise, "chit value");
  assertPaise(terms.roundingUnitPaise, "rounding unit");
  if (terms.chitValuePaise <= 0 || terms.chitValuePaise > MAX_PAISE) {
    throw new RangeError("chit value is out of range");
  }
  if (!Number.isInteger(terms.seatCount) || terms.seatCount < 2) {
    throw new RangeError("seat count must be a whole number, 2 or more");
  }
  if (terms.roundingUnitPaise < 1) throw new RangeError("rounding unit must be positive");
}

function figures(terms: GroupTerms, payoutPaise: Paise, commissionPaise: Paise): MonthFigures {
  const fullInstalmentPaise = perSeat(terms.chitValuePaise, terms);
  const duePaise = perSeat(payoutPaise + commissionPaise, terms);
  return {
    fullInstalmentPaise,
    commissionPaise,
    payoutPaise,
    duePaise,
    kasirPaise: fullInstalmentPaise - duePaise,
    roundingDiffPaise: duePaise * terms.seatCount - (payoutPaise + commissionPaise),
  };
}

export function commissionFor(chitValuePaise: Paise, rateBps: number): Paise {
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) {
    throw new RangeError("commission rate must be between 0% and 100%");
  }
  return Number(divideNearest(BigInt(chitValuePaise) * BigInt(rateBps), 10_000n));
}

/** A normal month: the auction amount is the discount the winner gives up. */
export function calculateAuction(
  terms: GroupTerms,
  rateBps: number,
  auctionPaise: Paise,
): AuctionResult {
  checkTerms(terms);
  assertPaise(auctionPaise, "auction amount");
  const commissionPaise = commissionFor(terms.chitValuePaise, rateBps);
  if (auctionPaise < commissionPaise) {
    return { ok: false, error: "below_commission", commissionPaise };
  }
  if (auctionPaise >= terms.chitValuePaise) {
    return { ok: false, error: "not_below_chit_value", commissionPaise };
  }
  return {
    ok: true,
    figures: figures(terms, terms.chitValuePaise - auctionPaise, commissionPaise),
  };
}

/** The company month: no auction, no commission, full chit value paid out. */
export function calculateCompanyMonth(terms: GroupTerms): MonthFigures {
  checkTerms(terms);
  return figures(terms, terms.chitValuePaise, 0);
}

/** The rate in force for a month: the latest "from month" not after it. */
export function rateForMonth(rates: RateChange[], monthNumber: number): number | null {
  let best: RateChange | null = null;
  for (const rate of rates) {
    if (rate.fromMonthNumber <= monthNumber && (!best || rate.fromMonthNumber > best.fromMonthNumber)) {
      best = rate;
    }
  }
  return best?.rateBps ?? null;
}
