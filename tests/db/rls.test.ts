import { beforeAll, describe, expect, it } from "vitest";
import { admin, anonymous, signedInUser, type Client } from "./helpers";

const TABLES = ["profiles", "members", "groups", "commission_rates", "seats"] as const;

let owner: Client;
let collector: Client;
let stranger: Client; // signed in but has no profile
let collectorId: string;
let ownerId: string;
let groupId: string;
let otherGroupId: string;
let mine: string; // member on the collector's seat
let payer: string; // pays for that seat
let other: string; // nothing to do with the collector
let seatIds: string[];

const newGroup = async (name: string) => {
  const { data, error } = await owner.rpc("create_group", {
    p_name: name, p_chit_value_paise: 20000000, p_seat_count: 25,
    p_start_month: "2027-01-01", p_due_day: 10, p_rounding: "keep_paise",
    p_rate_bps: 300, p_company_month_number: 2,
  });
  if (error) throw new Error(error.message);
  return data;
};

beforeAll(async () => {
  const o = await signedInUser("owner");
  const c = await signedInUser("collector");
  [owner, ownerId, collector, collectorId] = [o.client, o.id, c.client, c.id];
  stranger = (await signedInUser(null)).client;

  const { data: members, error } = await owner
    .from("members")
    .insert([{ name: "Sample Holder" }, { name: "Sample Payer" }, { name: "Sample Other" }])
    .select("id, name");
  if (error) throw new Error(error.message);
  const byName = Object.fromEntries(members.map((m) => [m.name, m.id]));
  [mine, payer, other] = [byName["Sample Holder"], byName["Sample Payer"], byName["Sample Other"]];

  groupId = await newGroup("RLS group");
  otherGroupId = await newGroup("RLS other group");
  const seats = await owner.from("seats").select("id").eq("group_id", groupId).order("seat_number");
  seatIds = seats.data!.map((s) => s.id);

  await owner.from("seats").update({ member_id: mine, collected_through: payer, collector_id: collectorId })
    .eq("id", seatIds[0]);
  await owner.from("seats").update({ member_id: other }).eq("id", seatIds[1]);
});

describe("not signed in", () => {
  it.each(TABLES)("cannot read %s", async (table) => {
    const { data, error } = await anonymous().from(table).select("*");
    expect(error?.code).toBe("42501");
    expect(data).toBeNull();
  });

  it("cannot sign up", async () => {
    const { error } = await anonymous().auth.signUp({ email: "new@example.test", password: "a-long-password" });
    expect(error?.code).toBe("signup_disabled");
  });
});

describe("signed in without a profile", () => {
  it.each(TABLES)("sees nothing in %s", async (table) => {
    const { data } = await stranger.from(table).select("*");
    expect(data).toEqual([]);
  });
});

describe("owner", () => {
  it("creates a group with all its seats and the first rate", async () => {
    const seats = await owner.from("seats").select("id").eq("group_id", otherGroupId);
    const rates = await owner.from("commission_rates").select("*").eq("group_id", otherGroupId);
    expect(seats.data).toHaveLength(25);
    expect(rates.data).toMatchObject([{ rate_bps: 300, from_month_number: 1 }]);
  });

  it("assigns several seats to one member, and refuses more than are empty", async () => {
    const ok = await owner.rpc("assign_seats", { p_group: otherGroupId, p_member: other, p_count: 24 });
    expect(ok.data).toBe(24);
    const tooMany = await owner.rpc("assign_seats", { p_group: otherGroupId, p_member: other, p_count: 2 });
    expect(tooMany.error?.message).toContain("NOT_ENOUGH_SEATS");
    const filled = await owner.from("seats").select("id").eq("group_id", otherGroupId).not("member_id", "is", null);
    expect(filled.data).toHaveLength(24); // the refused call changed nothing
  });

  it("keeps the rate from month 1", async () => {
    await owner.from("commission_rates").delete().eq("group_id", groupId).eq("from_month_number", 1);
    const rates = await owner.from("commission_rates").select("id").eq("group_id", groupId);
    expect(rates.data).toHaveLength(1);
  });

  it("cannot change the chit value or add seats", async () => {
    const change = await owner.from("groups").update({ chit_value_paise: 1 }).eq("id", groupId);
    expect(change.error?.code).toBe("42501");
    const extra = await owner.from("seats").insert({ group_id: groupId, seat_number: 26 });
    expect(extra.error?.code).toBe("42501");
  });

  it("cannot point the company seat at another group", async () => {
    const { error } = await owner.from("groups").update({ company_seat_id: seatIds[0] }).eq("id", otherGroupId);
    expect(error?.code).toBe("23503");
  });

  it("cannot assign a seat to the owner as collector", async () => {
    const { error } = await owner.from("seats").update({ collector_id: ownerId }).eq("id", seatIds[2]);
    expect(error).not.toBeNull();
  });
});

describe("collector", () => {
  it("sees only assigned seats", async () => {
    const { data } = await collector.from("seats").select("id");
    expect(data).toEqual([{ id: seatIds[0] }]);
  });

  it("sees the holder and the payer of those seats, nobody else", async () => {
    const { data } = await collector.from("members").select("id");
    expect(data!.map((m) => m.id).sort()).toEqual([mine, payer].sort());
  });

  it("sees only groups with an assigned seat", async () => {
    const { data } = await collector.from("groups").select("id");
    expect(data).toEqual([{ id: groupId }]);
  });

  it("sees no commission rates and only their own profile", async () => {
    expect((await collector.from("commission_rates").select("*")).data).toEqual([]);
    expect((await collector.from("profiles").select("id")).data).toEqual([{ id: collectorId }]);
  });

  it("cannot add or change anything", async () => {
    const inserted = await collector.from("members").insert({ name: "Nope" });
    expect(inserted.error?.code).toBe("42501");

    for (const attempt of [
      collector.from("members").update({ name: "Nope" }).eq("id", mine).select(),
      collector.from("seats").update({ member_id: other }).eq("id", seatIds[0]).select(),
      collector.from("groups").delete().eq("id", groupId).select(),
      collector.from("profiles").update({ active: true }).eq("id", collectorId).select(),
    ]) {
      expect((await attempt).data).toEqual([]);
    }

    const created = await collector.rpc("create_group", {
      p_name: "Nope", p_chit_value_paise: 100000, p_seat_count: 2, p_start_month: "2027-01-01",
      p_due_day: 1, p_rounding: "keep_paise", p_rate_bps: 300,
    });
    expect(created.error?.code).toBe("42501");
    const assigned = await collector.rpc("assign_seats", { p_group: groupId, p_member: mine, p_count: 1 });
    expect(assigned.error?.code).toBe("42501");
  });

  it("cannot become the owner", async () => {
    const { error } = await collector.from("profiles").update({ role: "owner" }).eq("id", collectorId);
    expect(error?.code).toBe("42501");
  });

  it("loses all access when blocked", async () => {
    await admin.from("profiles").update({ active: false }).eq("id", collectorId);
    for (const table of ["seats", "members", "groups"] as const) {
      expect((await collector.from(table).select("id")).data).toEqual([]);
    }
    await admin.from("profiles").update({ active: true }).eq("id", collectorId);
  });
});
