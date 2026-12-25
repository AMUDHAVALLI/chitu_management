import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  reporter: "list",
  // Set E2E_BROWSER_CHANNEL=msedge to use an installed browser instead of downloading one.
  use: { ...devices["Pixel 7"], channel: process.env.E2E_BROWSER_CHANNEL, baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: {
    command: "npm run build && npm run start -- --port 3100",
    url: "http://localhost:3100/login",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
