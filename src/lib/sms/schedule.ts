/** When reminders go out: the 30th (the last day of February), 9 AM and 8 PM in India. */
export type Slot = "morning" | "evening";

export type Due = { date: string; slot: Slot; validUntil: string };

const india = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/**
 * The reminder round that `now` belongs to, or null. A timer that fires at the wrong
 * time sends nothing. validUntil stops a phone that was offline from sending late.
 */
export function dueRound(now: Date): Due | null {
  const part = Object.fromEntries(india.formatToParts(now).map((p) => [p.type, p.value]));
  const lastDay = new Date(Date.UTC(Number(part.year), Number(part.month), 0)).getUTCDate();
  if (Number(part.day) !== Math.min(30, lastDay)) return null;

  const hour = Number(part.hour);
  const slot = hour >= 9 && hour < 12 ? "morning" : hour >= 20 && hour < 22 ? "evening" : null;
  if (!slot) return null;

  const date = `${part.year}-${part.month}-${part.day}`;
  const until = slot === "morning" ? "19:00:00" : "22:00:00";
  return { date, slot, validUntil: new Date(`${date}T${until}+05:30`).toISOString() };
}
