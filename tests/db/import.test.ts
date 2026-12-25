import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { analyse, guessSettings, noEdits, type ImportPayload } from "@/lib/import/analyse";
import { toGrids } from "@/lib/import/workbook";
import type { Json } from "@/lib/supabase/database.types";
import { sampleWorkbook } from "../fixtures/sample-workbook";
import { signedInUser, type Client } from "./helpers";

let owner: Client;
let collector: Client;
beforeAll(async () => {
  owner = (await signedInUser("owner")).client;
  collector = (await signedInUser("collector")).client;
});

function payload(): ImportPayload {
  const grid = toGrids(sampleWorkbook(`Import ${randomUUID()}`))[0];
  const settings = { ...guessSettings(grid), groupName: `Import ${randomUUID()}`, chitValue: "50000", dueDay: "10" };
  const result = analyse(grid, settings, { ...noEdits(), winners: { 3: 9 }, kept: { "due:6:3": true } }, []);
  return result.payload!;
}
const send = (client: Client, p: ImportPayload) => client.rpc("import_group", { p: p as unknown as Json });

describe("importing a sheet", () => {
  it("saves history as it was charged, with totals that add up", async () => {
    const p = payload();
    const { data: group, error } = await send(owner, p);
    expect(error).toBeNull();
    const months = await owner.from("months").select("*").eq("group_id", group!).order("month_number");
    expect(months.data).toMatchObject([
      { status: "closed", source: "import", due_paise: 1050000, calculated_due_paise: 1050000 },
      { status: "closed", type: "company", payout_paise: 5000000, due_paise: 1250000 },
      { status: "open", due_paise: 1060000, calculated_due_paise: 1050000, rounding_diff_paise: 40000 },
    ]);
    const totals = await owner.from("group_totals").select("*").eq("group_id", group!).single();
    expect(totals.data).toMatchObject({
      billed_paise: p.expected_billed_paise,
      collected_paise: p.expected_paid_paise,
      pending_paise: p.expected_billed_paise - p.expected_paid_paise,
    });
    const saved = await owner.from("groups").select("status, company_seat_id").eq("id", group!).single();
    expect(saved.data).toMatchObject({ status: "active" });
    expect(saved.data!.company_seat_id).toBe(months.data![1].winner_seat_id);

    // The app carries on from the next month.
    const seats = await owner.from("seats").select("id").eq("group_id", group!).order("seat_number");
    const next = await owner.rpc("confirm_month", {
      p_group: group!, p_month_number: 4, p_winner_seat: seats.data![1].id,
      p_auction_paise: 950000, p_expected_due_paise: 1050000,
    });
    expect(next.error).toBeNull();

    expect((await send(owner, p)).error?.message).toBe("DUPLICATE_GROUP");
  });

  it("saves nothing if any part is wrong", async () => {
    for (const [spoil, code] of [
      [(p: ImportPayload) => (p.expected_paid_paise += 1), "TOTALS_MISMATCH"],
      [(p: ImportPayload) => (p.months[2].payments[0] = 9999999), "MORE_THAN_DUE"],
    ] as const) {
      const p = payload();
      spoil(p);
      expect((await send(owner, p)).error?.message).toBe(code);
      expect((await owner.from("groups").select("id").eq("name", p.name)).data).toEqual([]);
    }
  });

  it("is for the owner only, and 'imported' cannot be used for new payments", async () => {
    expect((await send(collector, payload())).error?.message).toBe("OWNER_ONLY");
    const { data: group } = await send(owner, payload());
    const bill = await owner.from("bill_status").select("id").eq("group_id", group!).gt("balance_paise", 0).limit(1).single();
    const attempt = await owner.rpc("record_receipt", {
      p_request_id: randomUUID(), p_allocations: [{ bill_id: bill.data!.id, amount_paise: 100 }],
      p_paid_on: "2026-01-01", p_mode: "imported",
    });
    expect(attempt.error?.message).toBe("BAD_MODE");
  });
});
