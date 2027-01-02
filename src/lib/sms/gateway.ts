/**
 * Talks to "SMS Gateway for Android" (sms-gate.app), which makes the owner's own phone
 * send the message. Phone numbers and text are encrypted here and decrypted on the
 * phone, so the relay server in between cannot read them.
 */
import { createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto";

export type GatewayConfig = { url: string; username: string; password: string; passphrase: string };

/** Names (never values) of the server settings SMS still needs. */
export function missingSettings(env: Record<string, string | undefined> = process.env): string[] {
  return [
    "SMS_GATEWAY_USERNAME",
    "SMS_GATEWAY_PASSWORD",
    "SMS_GATEWAY_PASSPHRASE",
    "CRON_SECRET",
    "SUPABASE_SECRET_KEY",
    "APP_URL",
  ].filter((name) => !env[name]);
}

export function gatewayConfig(env: Record<string, string | undefined> = process.env): GatewayConfig | null {
  const { SMS_GATEWAY_USERNAME: username, SMS_GATEWAY_PASSWORD: password, SMS_GATEWAY_PASSPHRASE: passphrase } = env;
  if (!username || !password || !passphrase) return null;
  const url = env.SMS_GATEWAY_URL || "https://api.sms-gate.app/3rdparty/v1";
  return { url, username, password, passphrase };
}

const ITERATIONS = 75_000;

/** The app's passphrase format: AES-256-CBC, key from PBKDF2-SHA1, the salt is also the IV. */
export function encrypt(text: string, passphrase: string): string {
  const salt = randomBytes(16);
  const key = pbkdf2Sync(passphrase, salt, ITERATIONS, 32, "sha1");
  const cipher = createCipheriv("aes-256-cbc", key, salt);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return `$aes-256-cbc/pbkdf2-sha1$i=${ITERATIONS}$${salt.toString("base64")}$${data.toString("base64")}`;
}

async function call(config: GatewayConfig, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${config.url}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Basic ${Buffer.from(`${config.username}:${config.password}`).toString("base64")}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`SMS gateway answered ${response.status}`);
  return response.json();
}

/** Puts one SMS in the phone's queue. `mobile` is the 10 digit Indian number. */
export async function sendSms(
  config: GatewayConfig,
  message: { id: string; mobile: string; text: string; validUntil?: string; urgent?: boolean },
): Promise<void> {
  await call(config, "/messages", {
    id: message.id,
    textMessage: { text: encrypt(message.text, config.passphrase) },
    phoneNumbers: [encrypt(`+91${message.mobile}`, config.passphrase)],
    isEncrypted: true,
    ...(message.validUntil ? { validUntil: message.validUntil } : {}),
    // 100 and above skips the phone app's delays and working hours.
    ...(message.urgent ? { priority: 100 } : {}),
  });
}

export type SmsStatus = "queued" | "sent" | "delivered" | "failed";

export async function smsStatus(config: GatewayConfig, id: string): Promise<SmsStatus> {
  const { state } = (await call(config, `/messages/${encodeURIComponent(id)}`)) as { state?: string };
  if (state === "Sent") return "sent";
  if (state === "Delivered") return "delivered";
  if (state === "Failed" || state === "Cancelled") return "failed";
  return "queued";
}
