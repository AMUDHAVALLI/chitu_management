import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) {
  throw new Error("Browser tests only run against a local Supabase.");
}
const options = { auth: { persistSession: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);

const run = randomUUID().slice(0, 8);
const email = `month-${run}@example.test`;
const password = randomUUID();
const groupName = `Month group ${run}`;
const twoSeats = `Two Seats ${run}`;
let groupId: string;

// The group is prepared through the API; the month itself is run on the phone.
test.beforeAll(async () => {
  const user = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (user.error) throw user.error;
  await admin.from("profiles").insert({ id: user.data.user.id, name: "Month Owner", role: "owner" });

  const api = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
  await api.auth.signInWithPassword({ email, password });
  const group = await api.rpc("create_group", {
    p_name: groupName, p_chit_value_paise: 5000000, p_seat_count: 4, p_start_month: "2026-01-01",
    p_due_day: 10, p_rounding: "keep_paise", p_rate_bps: 300,
  });
  if (group.error) throw group.error;
  groupId = group.data;
  const members = await api.from("members")
    .insert([{ name: twoSeats }, { name: `Seat Three ${run}` }, { name: `Seat Four ${run}` }])
    .select("id, name");
  const id = (start: string) => members.data!.find((m) => m.name.startsWith(start))!.id;
  for (const [member, count] of [["Two", 2], ["Seat Three", 1], ["Seat Four", 1]] as const) {
    await api.rpc("assign_seats", { p_group: groupId, p_member: id(member), p_count: count });
  }
});

test("a full month: auction, bills, collection, payout, close", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  await page.getByRole("link", { name: "Groups" }).click();

  // Auction
  await page.getByRole("link", { name: groupName }).click();
  await page.getByRole("link", { name: "Month 1 auction" }).click();
  await page.getByLabel("Winner", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Auction amount").fill("9500");
  await expect(page.getByTestId("preview")).toContainText("₹40,500");
  await expect(page.getByTestId("preview")).toContainText("₹10,500");
  await page.getByRole("button", { name: "Confirm and create bills" }).click();
  await expect(page.getByText("Tick the box to confirm.")).toBeVisible();
  await page.getByLabel("I have checked the winner and the amount").check();
  await page.getByRole("button", { name: "Confirm and create bills" }).click();

  // Bills
  await expect(page.getByRole("heading", { name: "Month 1, Jan 2026" })).toBeVisible();
  await expect(page.getByTestId("month-totals")).toContainText("Pending: ₹42,000");
  const monthUrl = page.url();

  // Collection: one tap, a part payment, then one payment over two bills
  await page.goto(`/collect?group=${groupId}`);
  await expect(page.getByTestId("bill")).toHaveCount(4);
  const three = page.getByTestId("bill").filter({ hasText: `Seat Three ${run}` });
  await three.getByRole("button", { name: "Paid ₹10,500 (Cash)" }).click();
  await expect(page.getByTestId("bill")).toHaveCount(3);

  const four = page.getByTestId("bill").filter({ hasText: `Seat Four ${run}` });
  await four.locator("summary", { hasText: "Part payment" }).click();
  await four.getByLabel("Amount (₹)").fill("4000");
  await four.getByRole("button", { name: "Save part payment" }).click();
  await expect(four).toContainText("Part-paid");
  await expect(four).toContainText("₹6,500");

  await page.getByTestId("bill").filter({ hasText: twoSeats }).first()
    .getByRole("link", { name: "All bills and payments" }).click();
  await expect(page.getByTestId("member-balance")).toContainText("₹21,000");
  await page.getByLabel("Amount received (₹)").fill("15000");
  await page.getByRole("button", { name: "Split oldest first" }).click();
  await expect(page.getByTestId("split-total")).toContainText("₹15,000");
  await page.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByTestId("member-balance")).toContainText("₹6,000");

  // Cancel it with a reason, then take the whole amount again
  await page.locator("summary", { hasText: "Cancel this payment" }).click();
  await page.getByLabel("Reason").fill("wrong amount");
  await page.getByRole("button", { name: "Cancel this payment" }).click();
  await expect(page.getByTestId("member-balance")).toContainText("₹21,000");
  await page.getByLabel("Amount received (₹)").fill("21000");
  await page.getByRole("button", { name: "Split oldest first" }).click();
  await page.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByTestId("member-balance")).toContainText("Pending: ₹0");

  // Payout and close
  await page.goto(monthUrl);
  await expect(page.getByTestId("month-totals")).toContainText("Collected: ₹35,500");
  await expect(page.getByTestId("month-totals")).toContainText("Pending: ₹6,500");
  await expect(page.getByRole("button", { name: "Close month" })).toHaveCount(0);
  await page.getByRole("button", { name: "Record payout" }).click();
  await expect(page.getByTestId("payout-totals")).toContainText("Left to pay: ₹0");
  await page.getByRole("button", { name: "Close month" }).click();
  await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  await expect(page.getByText("Correct winner or amount")).toHaveCount(0);

  // The grid and the log
  await page.goto(`/groups/${groupId}`);
  await expect(page.getByTestId("group-totals")).toContainText("Billed: ₹42,000");
  await expect(page.getByTestId("group-totals")).toContainText("Collected: ₹35,500");
  await expect(page.getByTestId("group-totals")).toContainText("Pending: ₹6,500");
  await page.goto("/settings/log");
  await expect(page.getByText("Reason: wrong amount").first()).toBeVisible();
});
