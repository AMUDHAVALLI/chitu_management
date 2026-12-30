import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) {
  throw new Error("Browser tests only run against a local Supabase.");
}
const options = { auth: { persistSession: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);

const run = randomUUID().slice(0, 8);
const email = `report-${run}@example.test`;
const password = randomUUID();
const payer = `Payer ${run}`;
const groupName = `Report group ${run}`;

test.beforeAll(async () => {
  const user = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (user.error) throw user.error;
  await admin.from("profiles").insert({ id: user.data.user.id, name: "Report Owner", role: "owner" });
  const api = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
  await api.auth.signInWithPassword({ email, password });
  const group = await api.rpc("create_group", {
    p_name: groupName, p_chit_value_paise: 5000000, p_seat_count: 4, p_start_month: "2026-01-01",
    p_due_day: 10, p_rounding: "keep_paise", p_rate_bps: 300,
  });
  if (group.error) throw group.error;
  const member = await api.from("members").insert({ name: payer, phone: "9000000000" }).select("id").single();
  await api.rpc("assign_seats", { p_group: group.data, p_member: member.data!.id, p_count: 4 });
  const seat = await api.from("seats").select("id").eq("group_id", group.data).eq("seat_number", 1).single();
  const month = await api.rpc("confirm_month", {
    p_group: group.data, p_month_number: 1, p_winner_seat: seat.data!.id,
    p_auction_paise: 950000, p_expected_due_paise: 1050000,
  });
  if (month.error) throw month.error;
});

test("reminder, private bill page and reports", async ({ page, browser }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("UPI ID", { exact: true }).fill("sample@upi");
  await page.getByLabel("Name shown with the UPI ID").fill("Sample Chits");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  // Each member has an ID number, and searching by it finds them.
  const { data: row } = await admin.from("members").select("member_no").eq("name", payer).single();
  const code = `M${String(row!.member_no).padStart(3, "0")}`;
  await page.goto(`/members?q=${code}`);
  await expect(page.getByRole("link", { name: new RegExp(payer) })).toContainText(code);

  await page.goto("/reminders");
  await page.getByRole("button", { name: /Prepare bill links/ }).click();
  const card = page.getByTestId("reminder").filter({ hasText: payer });
  await card.locator("summary", { hasText: "See the message" }).click();
  await expect(card.getByTestId("message")).toContainText("₹42,000");
  await expect(card.getByTestId("message")).toContainText(`${groupName}, ${code} (1): ₹10,500`);
  const whatsapp = await card.getByRole("link", { name: "Open in WhatsApp" }).getAttribute("href");
  expect(whatsapp).toContain("https://wa.me/919000000000?text=");
  const billUrl = await card.getByRole("link", { name: "Open their bill page" }).getAttribute("href");

  // The member opens the link without signing in.
  const visitor = await browser.newContext();
  const bill = await visitor.newPage();
  const response = await bill.goto(billUrl!);
  expect(response!.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(bill.getByTestId("bill-total")).toContainText("₹42,000");
  await expect(bill.getByRole("link", { name: "Pay ₹42,000 by UPI" })).toHaveAttribute(
    "href", /^upi:\/\/pay\?pa=sample@upi&pn=Sample%20Chits&am=42000\.00&cu=INR/,
  );
  await expect(bill.getByRole("img", { name: "UPI QR code" })).toBeVisible();
  // Above ₹2,000 the page explains paying by UPI ID, and copies what is needed.
  await expect(bill.getByText("Above ₹2,000")).toBeVisible();
  await visitor.grantPermissions(["clipboard-read", "clipboard-write"]);
  const clipboard = () => bill.evaluate(() => navigator.clipboard.readText());
  await bill.getByRole("button", { name: "Copy UPI ID" }).click();
  await expect(bill.getByRole("button", { name: "Copied" })).toHaveCount(1);
  expect(await clipboard()).toBe("sample@upi");
  await bill.getByRole("button", { name: "Copy amount" }).click();
  await expect(bill.getByRole("button", { name: "Copied" })).toHaveCount(2);
  expect(await clipboard()).toBe("42000");
  await bill.goto("/reports");
  await expect(bill).toHaveURL(/\/login$/);
  expect((await bill.request.get("/api/reports/commission?format=pdf", { maxRedirects: 0 })).status()).toBe(307);
  await visitor.close();

  await page.goto("/reports");
  for (const [kind, button, start] of [
    ["pending", "PDF", "%PDF"], ["pending", "Excel", "PK"], ["month", "PDF", "%PDF"],
    ["commission", "Excel", "PK"], ["member", "PDF", "%PDF"],
  ]) {
    const download = page.waitForEvent("download");
    await page.getByTestId(`report-${kind}`).getByRole("button", { name: button }).click();
    const file = await (await download).path();
    expect((await readFile(file)).subarray(0, start.length).toString()).toBe(start);
  }
});
