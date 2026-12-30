import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(url ?? "")) {
  throw new Error("Browser tests only run against a local Supabase.");
}
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

test("SMS cannot be switched on before the phone is connected; strangers cannot start a round", async ({ page, request }) => {
  const email = `sms-${randomUUID().slice(0, 8)}@example.test`;
  const password = randomUUID();
  const user = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (user.error) throw user.error;
  await admin.from("profiles").insert({ id: user.data.user.id, name: "Sms Owner", role: "owner" });

  for (const authorization of ["", "Bearer wrong"]) {
    const refused = await request.post("/api/cron/reminders", { headers: { authorization }, maxRedirects: 0 });
    expect(refused.status()).toBe(401);
  }

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await page.goto("/reminders");
  await page.getByRole("link", { name: "Automatic SMS reminders" }).click();
  await expect(page.getByTestId("sms-state")).toHaveText("Sending is off.");
  // With no phone connected it names what is missing and cannot be switched on.
  await expect(page.getByTestId("sms-missing")).toContainText("SMS_GATEWAY_USERNAME");
  await expect(page.getByRole("button", { name: "Turn sending on" })).toHaveCount(0);

  // Back returns to where we came from, and Home has no Back button.
  const back = page.getByRole("button", { name: "Back", exact: true });
  await back.click();
  await expect(page).toHaveURL(/\/reminders$/);
  await page.goto("/dashboard");
  await expect(back).toHaveCount(0);
});
