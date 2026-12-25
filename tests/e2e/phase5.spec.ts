import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) {
  throw new Error("Browser tests only run against a local Supabase.");
}
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const run = randomUUID().slice(0, 8);
const email = `safe-${run}@example.test`;
const first = randomUUID();
const second = randomUUID();

test.beforeAll(async () => {
  const user = await admin.auth.admin.createUser({ email, password: first, email_confirm: true });
  if (user.error) throw user.error;
  await admin.from("profiles").insert({ id: user.data.user.id, name: `Safe Owner ${run}`, role: "owner" });
});

test("install files and security headers", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(manifest.status()).toBe(200);
  for (const icon of (await manifest.json()).icons) {
    expect((await request.get(icon.src, { maxRedirects: 0 })).headers()["content-type"]).toBe("image/png");
  }
  const headers = (await request.get("/login")).headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});

test("change password and download a backup", async ({ page }) => {
  const signIn = async (password: string) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
  };
  await signIn(first);
  await page.getByRole("link", { name: `Safe Owner ${run}` }).click();
  await page.getByLabel("Current password").fill("not-my-password");
  await page.getByLabel("New password").fill(second);
  await page.getByRole("button", { name: "Change password" }).click();
  // Next.js adds its own empty alert region, so match by the message.
  await expect(page.getByText("The current password is wrong.")).toBeVisible();
  await page.getByLabel("Current password").fill(first);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(second);
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download backup" }).click();
  const file = await readFile(await (await download).path());
  expect(JSON.parse(gunzipSync(file).toString()).format).toBe(1);
});
