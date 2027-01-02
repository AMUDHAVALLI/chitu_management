import { timingSafeEqual } from "node:crypto";
import { gatewayConfig } from "@/lib/sms/gateway";
import { runReminders } from "@/lib/sms/run";
import { testRound } from "@/lib/sms/test-round";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

function allowed(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Called by the database timer at 9 AM and 8 PM. It sends only on the reminder day. */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !allowed(request.headers.get("authorization"), secret)) {
    return new Response("Not allowed", { status: 401 });
  }
  const config = gatewayConfig();
  const appUrl = process.env.APP_URL;
  if (!config || !appUrl) return new Response("SMS is not set up", { status: 503 });
  const db = createAdminClient();
  // TEMPORARY: see test-round.ts.
  return Response.json((await testRound(db, config)) ?? (await runReminders(db, config, appUrl)));
}
