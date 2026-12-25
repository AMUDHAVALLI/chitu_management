/**
 * All money in this app is a whole number of paise. Nothing here ever goes
 * through a floating point rupee value.
 */
export type Paise = number;

/** Largest amount accepted: ₹100 crore. Keeps every product exact. */
export const MAX_PAISE = 100_00_00_000 * 100;

export function assertPaise(value: number, name = "amount"): asserts value is Paise {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${name} must be a whole number of paise, got ${value}`);
  }
}

/**
 * Reads what a person types ("1,81,500", "₹2497.50") into paise.
 * Returns null for anything that is not a plain non-negative amount.
 */
export function parseRupees(input: string): Paise | null {
  const text = input.replace(/[₹,\s]/g, "");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise <= MAX_PAISE ? paise : null;
}

/** Indian format: ₹1,81,500 or ₹2,497.50. Paise are shown only when present. */
export function formatINR(paise: Paise): string {
  assertPaise(paise);
  const abs = Math.abs(paise);
  const rupees = String((abs - (abs % 100)) / 100);
  const rest = abs % 100;
  const last3 = rupees.slice(-3);
  const head = rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  const grouped = head ? `${head},${last3}` : last3;
  const decimals = rest ? `.${String(rest).padStart(2, "0")}` : "";
  return `${paise < 0 ? "-" : ""}₹${grouped}${decimals}`;
}

/** Paise as a plain rupee string for pre-filling inputs: 249750 -> "2497.50". */
export function paiseToInput(paise: Paise): string {
  return formatINR(paise).replace(/[₹,]/g, "");
}

/** "3" or "2.5" percent to basis points (300, 250). Up to two decimals. */
export function parsePercent(input: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const bps = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return bps <= 10_000 ? bps : null;
}

export function formatPercent(bps: number): string {
  const rest = bps % 100;
  const whole = (bps - rest) / 100;
  return rest ? `${whole}.${String(rest).padStart(2, "0").replace(/0$/, "")}%` : `${whole}%`;
}
