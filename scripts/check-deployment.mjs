// Checks the live system from the outside, as a stranger would. Changes nothing.
// Usage: node --env-file=.env.hosted scripts/check-deployment.mjs
import { createClient } from "@supabase/supabase-js";
import { env } from "./lib.mjs";

const app = env("APP_URL").replace(/\/$/, "");
const stranger = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
  auth: { persistSession: false },
});

let failed = false;
const check = (label, pass) => {
  console.log(`${pass ? "OK  " : "FAIL"} ${label}`);
  failed ||= !pass;
};

for (const table of ["members", "bills", "receipts", "settings", "member_bill_links", "bill_status"]) {
  const { data, error } = await stranger.from(table).select("*").limit(1);
  check(`a stranger cannot read ${table}`, !!error && !data);
}

// An address that cannot exist, so nothing is created if sign-up were open.
const signUp = await stranger.auth.signUp({ email: "check@invalid.invalid", password: crypto.randomUUID() });
check("public sign-up is switched off", signUp.error?.code === "signup_disabled");

const home = await fetch(`${app}/dashboard`, { redirect: "manual" });
check("the app sends a signed-out visitor to the login page", home.headers.get("location")?.endsWith("/login") === true);
const login = await fetch(`${app}/login`);
check("the login page loads over https", app.startsWith("https://") && login.ok);
check("the app refuses to be framed", login.headers.get("x-frame-options") === "DENY");
check("the app can be installed", (await fetch(`${app}/manifest.webmanifest`)).ok);

process.exitCode = failed ? 1 : 0;
