import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { otherSheet, sampleWorkbook } from "../fixtures/sample-workbook";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) {
  throw new Error("Browser tests only run against a local Supabase.");
}
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const run = randomUUID().slice(0, 8);
const email = `import-${run}@example.test`;
const password = randomUUID();
const sheet = `Imp ${run}`;

test.beforeAll(async () => {
  const user = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (user.error) throw user.error;
  await admin.from("profiles").insert({ id: user.data.user.id, name: "Import Owner", role: "owner" });
});

test("import a sheet, then see it on the dashboard, member page and pending list", async ({ page }, info) => {
  const workbook = sampleWorkbook(sheet, ` ${run}`);
  otherSheet(workbook);
  const file = info.outputPath("old.xlsx");
  await workbook.xlsx.writeFile(file);

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("link", { name: "Import from Excel" }).click();
  await page.getByLabel("Excel file").setInputFiles(file);
  await page.getByRole("checkbox", { name: sheet }).check();

  const editor = page.getByTestId(`sheet-${sheet}`);
  await editor.getByLabel("Chit value").fill("50000");
  await editor.getByLabel("Due day").fill("10");
  await expect(editor.getByTestId("issues")).toContainText("To fix or decide: 2");
  await expect(editor.getByRole("button", { name: "Save this sheet" })).toBeDisabled();

  await editor.getByLabel('Month 3, sheet says "Bala S."').selectOption({ label: `Seat 3: Bala Sample ${run}` });
  await expect(editor.getByTestId("issues")).toContainText("due is ₹10,600 but the formula gives ₹10,500");
  await editor.getByLabel("Keep as written").check();
  await expect(editor.getByTestId("import-totals")).toContainText("Billed ₹1,34,400, paid ₹94,100, pending ₹40,300");
  // Wide tables must scroll inside themselves, never the whole page.
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= screen.width);
  expect(await fits()).toBe(true);
  await editor.getByRole("button", { name: "Save this sheet" }).click();
  await editor.getByRole("link", { name: "Saved. Open the group" }).click();

  await expect(page.getByTestId("group-totals")).toContainText("Collected: ₹94,100");
  await expect(page.getByTestId("group-totals")).toContainText("Pending: ₹40,300");

  expect(await fits()).toBe(true);

  // Month by month: who has paid and who has not.
  await page.getByRole("link", { name: "Collect" }).click();
  await page.getByLabel("Group").selectOption({ label: sheet });
  await page.getByLabel("Month").selectOption({ label: "Feb 2026" });
  await page.getByRole("button", { name: "Show" }).click();
  const chips = page.getByTestId("status-chips");
  await expect(chips.getByRole("link", { name: "Paid 3", exact: true })).toBeVisible();
  await expect(chips.getByRole("link", { name: "Unpaid 1" })).toBeVisible();
  await expect(page.getByTestId("collect-totals")).toContainText("Collected: ₹37,500, Pending: ₹12,500");
  await expect(page.getByTestId("bill")).toHaveCount(1);
  await chips.getByRole("link", { name: "Paid 3", exact: true }).click();
  await expect(page.getByTestId("bill")).toHaveCount(3);
  await expect(page.getByLabel("Month")).toHaveValue("2026-02");
  expect(await fits()).toBe(true);

  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByTestId("group-progress").filter({ hasText: sheet })).toContainText("3 of 4 months");
  await expect(page.getByTestId("payouts-due")).toContainText(`Bala Sample ${run}`);

  await page.getByRole("link", { name: "Pending list" }).click();
  await page.getByLabel("Group").selectOption({ label: sheet });
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByTestId("pending-total")).toContainText("₹40,300");

  await page.getByTestId("payer").filter({ hasText: `Bala Sample ${run}` }).getByRole("link", { name: `Bala Sample ${run}` }).click();
  await page.getByRole("link", { name: "Members" }).click();
  await page.getByRole("searchbox").fill(`Bala Sample ${run}`);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: new RegExp(`Bala Sample ${run}`) }).first().click();
  await expect(page.getByTestId("balance")).toBeVisible();
  await expect(page.getByTestId("wins")).toContainText(sheet);
});
