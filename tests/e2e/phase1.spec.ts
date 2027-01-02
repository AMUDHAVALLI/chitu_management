import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) {
  throw new Error("Browser tests only run against a local Supabase.");
}
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const run = randomUUID().slice(0, 8);
const password = randomUUID();
const ownerEmail = `owner-${run}@example.test`;
const collectorEmail = `collector-${run}@example.test`;
const collectorName = `Collector ${run}`;
const memberName = `Test Member ${run}`;
const groupName = `Test group ${run}`;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email: ownerEmail, password, email_confirm: true,
  });
  if (error) throw error;
  await admin.from("profiles").insert({ id: data.user.id, name: "Test Owner", role: "owner" });
});

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("link", { name: "Groups" })).toBeVisible();
  await page.getByRole("link", { name: "Groups" }).click();
  await expect(page.getByRole("heading", { name: "Groups" })).toBeVisible();
}

test("signed-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/members");
  await expect(page).toHaveURL(/\/login$/);
});

test("owner sets up a collector, a member, a group and seats", async ({ page }) => {
  await signIn(page, ownerEmail);

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Name", { exact: true }).fill(collectorName);
  await page.getByLabel("Email").fill(collectorEmail);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Add collector" }).click();
  await expect(page.getByText(`${collectorName} (Collector)`)).toBeVisible();

  await page.getByRole("link", { name: "Members" }).click();
  await page.locator("summary", { hasText: "Add member" }).click();
  await page.getByLabel("Name", { exact: true }).fill(memberName);
  await page.getByLabel("Mobile number").fill("9000000000");
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByRole("heading", { name: memberName })).toBeVisible();

  await page.getByRole("link", { name: "Groups" }).click();
  await page.getByRole("link", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(groupName);
  await page.getByLabel("Chit value").fill("2,00,000");
  await page.getByLabel("Number of seats").fill("25");
  await page.getByLabel("Start month").fill("2027-01");
  await page.getByLabel("Due day").fill("10");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: groupName })).toBeVisible();

  await page.getByLabel("Auction amount").fill("18500");
  const preview = page.getByTestId("preview");
  await expect(preview).toContainText("₹1,81,500");
  await expect(preview).toContainText("₹7,500");
  await expect(preview).toContainText("₹500");

  await page.getByLabel("Month number").fill("2");
  await expect(page.getByText("Company month: no auction, no commission.")).toBeVisible();
  await expect(preview).toContainText("₹8,000");

  // The list shows each name with its member ID.
  const members = page.getByLabel("Member", { exact: true }).first();
  const option = members.locator("option", { hasText: memberName });
  await members.selectOption((await option.getAttribute("value"))!);
  await page.getByLabel("How many seats").fill("2");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("2 of 25 seats filled")).toBeVisible();

  const seat = page.getByTestId("seat-1");
  await seat.locator("summary").click();
  await seat.getByLabel("Collector").selectOption({ label: collectorName });
  await seat.getByRole("button", { name: "Save" }).click();
  await expect(seat.locator("summary")).toContainText(collectorName);
});

test("collector sees only the assigned seat and no owner tools", async ({ page }) => {
  await signIn(page, collectorEmail);
  await expect(page.getByRole("link", { name: "New group" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);

  await page.getByRole("link", { name: groupName }).click();
  await expect(page.getByTestId("seat-1")).toContainText(memberName);
  await expect(page.getByTestId("seat-2")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
  await expect(page.getByTestId("preview")).toHaveCount(0);

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/groups$/);
});
