import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { anonymous, signedInUser, type Client } from "./helpers";

let owner: Client;
let collector: Client;
const members: Record<string, string> = {};
let token: string;

function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}
type Page = { name: string; bills: { member_name: string; balance_paise: number }[] } | null;
const open = async (value: string) => must(await anonymous().rpc("bill_page", { p_token: value }).maybeSingle()) as Page;

beforeAll(async () => {
  owner = (await signedInUser("owner")).client;
  collector = (await signedInUser("collector")).client;
  const tag = randomUUID().slice(0, 6);
  const rows = must(
    await owner.from("members").insert(["Payer", "Paid For", "Stranger"].map((n) => ({ name: `${n} ${tag}`, phone: "9000000000" })))
      .select("id, name"),
  );
  for (const key of ["Payer", "Paid For", "Stranger"]) members[key] = rows.find((r) => r.name.startsWith(key))!.id;

  const group = must(await owner.rpc("create_group", {
    p_name: `Page ${tag}`, p_chit_value_paise: 5000000, p_seat_count: 3, p_start_month: "2026-01-01",
    p_due_day: 10, p_rounding: "keep_paise", p_rate_bps: 300,
  }));
  const seats = must(await owner.from("seats").select("id").eq("group_id", group).order("seat_number")).map((s) => s.id);
  for (const [i, key] of ["Payer", "Paid For", "Stranger"].entries()) {
    must(await owner.from("seats").update({ member_id: members[key], collected_through: i === 1 ? members.Payer : null })
      .eq("id", seats[i]).select());
  }
  // ₹50,000, 3 seats, auction ₹9,500: due (40,500 + 1,500) / 3 = ₹14,000.
  must(await owner.rpc("confirm_month", {
    p_group: group, p_month_number: 1, p_winner_seat: seats[0], p_auction_paise: 950000, p_expected_due_paise: 1400000,
  }));
  must(await owner.rpc("ensure_bill_links", { p_members: [members.Payer] }));
  token = must(await owner.from("member_bill_links").select("token").eq("member_id", members.Payer).single()).token;
});

describe("private bill page", () => {
  it("has a long random address", () => {
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("shows the payer their own bills and those they pay for, and nobody else's", async () => {
    const page = await open(token);
    expect(page!.bills.map((b) => b.member_name.split(" ")[0]).sort()).toEqual(["Paid", "Payer"]);
    expect(JSON.stringify(page)).not.toContain("Stranger");
    expect(JSON.stringify(page)).not.toContain("9000000000");
  });

  it("shows nothing for a wrong token", async () => {
    for (const wrong of ["", "x".repeat(43), members.Payer]) expect(await open(wrong)).toBeNull();
  });

  it("gives an outsider no other way in", async () => {
    expect((await anonymous().from("bill_status").select("*")).error?.code).toBe("42501");
    for (const table of ["settings", "member_bill_links", "bills", "members"] as const) {
      expect((await anonymous().from(table).select("*")).error?.code, table).toBe("42501");
    }
    expect((await anonymous().rpc("ensure_bill_links", { p_members: [members.Payer] })).error?.code).toBe("42501");
  });

  it("stops working when the owner makes a new address", async () => {
    must(await owner.rpc("reset_bill_link", { p_member: members.Payer }));
    expect(await open(token)).toBeNull();
  });

  it("keeps links and settings from collectors", async () => {
    expect((await collector.from("member_bill_links").select("*")).data).toEqual([]);
    expect((await collector.from("settings").select("*")).data).toEqual([]);
    expect((await collector.rpc("ensure_bill_links", { p_members: [members.Payer] })).error?.message).toBe("OWNER_ONLY");
  });
});
