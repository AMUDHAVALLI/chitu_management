import { formatINR, type Paise } from "@/lib/calc/money";

export type MessageBill = {
  group_name: string;
  seat_number: number;
  member_no?: number | null;
  member_seat?: number | null;
  member_id: string;
  member_name: string;
  balance_paise: Paise;
};

/** One line per seat, adding up its unpaid months. Seats paid for others carry their name. */
export function dueLines(bills: MessageBill[], payerId: string, seatLabel: (bill: MessageBill) => string): string {
  const seats = new Map<string, { label: string; paise: number }>();
  for (const bill of bills) {
    const who = bill.member_id === payerId ? "" : ` (${bill.member_name})`;
    const label = `${bill.group_name}, ${seatLabel(bill)}${who}`;
    const seat = seats.get(label) ?? { label, paise: 0 };
    seat.paise += bill.balance_paise;
    seats.set(label, seat);
  }
  return [...seats.values()].map((s) => `${s.label}: ${formatINR(s.paise)}`).join("\n");
}

export function fillTemplate(
  template: string,
  values: { name: string; total: string; details: string; link: string },
): string {
  return template.replace(/\{(name|total|details|link)\}/g, (_, key: keyof typeof values) => values[key]);
}

/** Opens WhatsApp with the message typed, ready for the owner to press send. */
export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/91${phone}?text=${encodeURIComponent(message)}`;
}

/** A UPI payment request. The amount is written from paise, never from a decimal number. */
export function upiLink(upiId: string, payee: string, paise: Paise, note: string): string {
  const amount = `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
  const query = Object.entries({ pa: upiId, pn: payee, am: amount, cu: "INR", tn: note.slice(0, 50) })
    .map(([key, value]) => `${key}=${encodeURIComponent(value).replace(/%40/g, "@")}`)
    .join("&");
  return `upi://pay?${query}`;
}
