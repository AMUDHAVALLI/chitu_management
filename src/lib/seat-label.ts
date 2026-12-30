import { t } from "@/lib/i18n/en";

/**
 * A seat is named by its holder's member ID: "M007", or "M007 (2)" for the second seat
 * the same person holds in a group. A seat with nobody in it still shows its number.
 */
type Named = { seat_number: number; member_no?: number | null; member_seat?: number | null };

export function billLabel(bill: Named): string {
  if (!bill.member_no) return t.seats.seat(bill.seat_number);
  const code = t.members.code(bill.member_no);
  return bill.member_seat ? `${code} (${bill.member_seat})` : code;
}

/** The same label for each seat of one group, keyed by seat id. */
export function seatLabels(
  seats: { id: string; seat_number: number; member_id: string | null }[],
  members: { id: string; member_no: number }[],
): Map<string, string> {
  const numbers = new Map(members.map((m) => [m.id, m.member_no]));
  const ordered = [...seats].sort((a, b) => a.seat_number - b.seat_number);
  return new Map(
    ordered.map((seat) => {
      const held = ordered.filter((s) => seat.member_id && s.member_id === seat.member_id);
      const label = billLabel({
        seat_number: seat.seat_number,
        member_no: seat.member_id ? numbers.get(seat.member_id) : null,
        member_seat: held.length > 1 ? held.indexOf(seat) + 1 : null,
      });
      return [seat.id, label];
    }),
  );
}
