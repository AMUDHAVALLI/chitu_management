import { createDecipheriv, pbkdf2Sync, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GatewayConfig } from "@/lib/sms/gateway";
import { runReminders, sendNow } from "@/lib/sms/run";
import { admin, anonymous, signedInUser, type Client } from "./helpers";

// A stand-in for the SMS gateway, so that nothing real is ever sent.
type Sent = { id: string; textMessage: { text: string }; phoneNumbers: string[] };
const sent: Sent[] = [];
let server: Server;
let config: GatewayConfig;
let owner: Client;
let collector: Client;
const members: Record<string, string> = {};
// Fresh numbers each run, so members left over from an earlier run are not counted.
const phone = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
const owes = phone();
const pays = phone();

const morning = new Date("2026-04-30T09:00:00+05:30");
const evening = new Date("2026-04-30T20:00:00+05:30");

function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

function read(value: string) {
  const [, , iterations, salt, data] = value.split("$");
  const iv = Buffer.from(salt, "base64");
  const key = pbkdf2Sync(config.passphrase, iv, Number(iterations.slice(2)), 32, "sha1");
  const decipher = createDecipheriv("aes-256-cbc", key, iv);
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

const run = (now: Date) => runReminders(admin, config, "https://chit.example", now);
/** The log rows of this test's members, whatever other data the database holds. */
const rows = async (slot: string) =>
  must(
    await owner.from("sms_reminders").select("member_id, amount_paise, status")
      .eq("slot", slot).in("member_id", Object.values(members)),
  );

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      response.setHeader("content-type", "application/json");
      if (request.method === "POST") sent.push(JSON.parse(body));
      response.end(JSON.stringify({ state: request.method === "POST" ? "Pending" : "Delivered" }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  config = { url: `http://127.0.0.1:${port}`, username: "u", password: "p", passphrase: "a test passphrase" };

  owner = (await signedInUser("owner")).client;
  collector = (await signedInUser("collector")).client;
  must(await admin.from("sms_reminders").delete().eq("run_date", "2026-04-30").select("id"));
  const tag = randomUUID().slice(0, 6);
  const added = must(
    await owner.from("members").insert([
      { name: `Owes ${tag}`, phone: owes },
      { name: `Pays ${tag}`, phone: pays },
      { name: `Silent ${tag}`, phone: "" },
    ]).select("id, name"),
  );
  for (const key of ["Owes", "Pays", "Silent"]) members[key] = added.find((r) => r.name.startsWith(key))!.id;

  const group = must(await owner.rpc("create_group", {
    p_name: `Sms ${tag}`, p_chit_value_paise: 5000000, p_seat_count: 3, p_start_month: "2026-01-01",
    p_due_day: 10, p_rounding: "keep_paise", p_rate_bps: 300,
  }));
  const seats = must(await owner.from("seats").select("id").eq("group_id", group).order("seat_number")).map((s) => s.id);
  for (const [i, key] of ["Owes", "Pays", "Silent"].entries()) {
    must(await owner.from("seats").update({ member_id: members[key] }).eq("id", seats[i]).select());
  }
  must(await owner.rpc("confirm_month", {
    p_group: group, p_month_number: 1, p_winner_seat: seats[0], p_auction_paise: 950000, p_expected_due_paise: 1400000,
  }));
});

afterAll(async () => {
  must(await owner.from("settings").update({ sms_enabled: false }).eq("only_row", true).select("id"));
  server.close();
});

describe("automatic SMS reminders", () => {
  it("sends nothing while switched off, which is how it starts", async () => {
    expect(await run(morning)).toEqual({ skipped: "switched_off" });
    expect(sent).toHaveLength(0);
  });

  it("messages each person who owes, once, and records those without a number", async () => {
    must(await owner.from("settings").update({ sms_enabled: true }).eq("only_row", true).select("id"));
    await run(morning);
    const texts = sent.map((m) => ({ to: read(m.phoneNumbers[0]), text: read(m.textMessage.text) }));
    const mine = texts.filter((m) => [`+91${owes}`, `+91${pays}`].includes(m.to));
    expect(mine).toHaveLength(2);
    expect(mine[0].text).toContain("Rs 14,000");
    expect(mine[0].text).toMatch(/https:\/\/chit\.example\/bill\/[A-Za-z0-9_-]{43}$/);
    const log = await rows("morning");
    expect(log.map((r) => r.status).sort()).toEqual(["failed", "queued", "queued"]);

    const before = sent.length;
    expect(await run(morning)).toEqual({ queued: 0, failed: 0 });
    expect(sent).toHaveLength(before);
  });

  it("leaves out whoever has paid by the evening", async () => {
    const bill = must(await owner.from("bill_status").select("id").eq("member_id", members.Pays).single());
    must(await owner.rpc("record_receipt", {
      p_request_id: randomUUID(), p_paid_on: "2026-04-30", p_mode: "cash",
      p_allocations: [{ bill_id: bill.id!, amount_paise: 1400000 }],
    }));
    await run(evening);
    const paid = (await rows("evening")).map((r) => r.member_id);
    expect(paid).toContain(members.Owes);
    expect(paid).not.toContain(members.Pays);
  });

  it("sends to one person at once, as often as asked, even while switched off", async () => {
    must(await owner.from("settings").update({ sms_enabled: false }).eq("only_row", true).select("id"));
    const before = sent.length;
    for (let i = 0; i < 2; i++) {
      expect(await sendNow(admin, config, "https://chit.example", members.Owes, "2026-05-02")).toEqual({});
    }
    expect(sent).toHaveLength(before + 2);
    expect(sent.at(-1)).toMatchObject({ priority: 100 });
    expect(read(sent.at(-1)!.textMessage.text)).toContain("Rs 14,000");
    expect((await sendNow(admin, config, "https://chit.example", members.Pays, "2026-05-02")).error).toBeTruthy();
    expect((await sendNow(admin, config, "https://chit.example", members.Silent, "2026-05-02")).error).toBeTruthy();
    expect(sent).toHaveLength(before + 2);
  });

  it("shows the log to the owner only", async () => {
    expect((await collector.from("sms_reminders").select("*")).data).toEqual([]);
    expect((await anonymous().from("sms_reminders").select("*")).error?.code).toBe("42501");
  });
});
