import { beforeAll, describe, expect, it } from "vitest";
import { calculateAuction, calculateCompanyMonth, type Rounding } from "@/lib/calc/chit";
import { CALCULATION_TABLE } from "../fixtures/calculation-table";
import { signedInUser, type Client } from "./helpers";

let owner: Client;
beforeAll(async () => {
  owner = (await signedInUser("owner")).client;
});

async function inDatabase(
  chit: number, seats: number, bps: number, auction: number | null, rounding: Rounding,
) {
  const { data, error } = await owner
    .rpc("calc_month", {
      p_chit_value_paise: chit,
      p_seat_count: seats,
      p_rate_bps: bps,
      p_auction_paise: auction as number,
      p_rounding: rounding,
      p_unit_paise: 100,
    })
    .single();
  if (error) throw new Error(error.message);
  return {
    fullInstalmentPaise: data.full_instalment_paise,
    commissionPaise: data.commission_paise,
    payoutPaise: data.payout_paise,
    duePaise: data.due_paise,
    kasirPaise: data.kasir_paise,
    roundingDiffPaise: data.rounding_diff_paise,
  };
}

describe("database calculation", () => {
  it.each(CALCULATION_TABLE)("matches the table: $chit, auction $auction", async (row) => {
    const result = await inDatabase(row.chit * 100, row.seats, row.bps, row.auction * 100, "keep_paise");
    expect(result).toMatchObject({ payoutPaise: row.payout * 100, duePaise: row.due, kasirPaise: row.kasir });
  });

  it("agrees with the TypeScript engine across awkward amounts", async () => {
    const chits = [10000000, 9999999, 33333333, 5000001];
    const seatCounts = [3, 7, 20, 30];
    const roundings: Rounding[] = ["keep_paise", "round_up", "round_down"];
    for (const chit of chits) {
      for (const seats of seatCounts) {
        for (const rounding of roundings) {
          const terms = { chitValuePaise: chit, seatCount: seats, rounding, roundingUnitPaise: 100 };
          expect(await inDatabase(chit, seats, 250, null, rounding)).toEqual(calculateCompanyMonth(terms));
          const auction = Math.floor(chit / 7);
          const local = calculateAuction(terms, 250, auction);
          if (!local.ok) throw new Error(local.error);
          expect(await inDatabase(chit, seats, 250, auction, rounding)).toEqual(local.figures);
        }
      }
    }
  });

  it("applies the auction limits", async () => {
    await expect(inDatabase(5000000, 20, 300, 149999, "keep_paise")).rejects.toThrow("BELOW_COMMISSION");
    await expect(inDatabase(5000000, 20, 300, 5000000, "keep_paise")).rejects.toThrow("NOT_BELOW_CHIT_VALUE");
  });
});
