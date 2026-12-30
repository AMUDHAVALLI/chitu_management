import Link from "next/link";
import type { Bill } from "@/lib/bills";
import { sum } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { formatMonth } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import type { Database } from "@/lib/supabase/database.types";

type Month = Database["public"]["Tables"]["months"]["Row"];
type Seat = { id: string };

const cell = "border px-2 py-1 text-right whitespace-nowrap";
const head = "sticky left-0 border bg-background px-2 py-1 text-left whitespace-nowrap";
const tone = { paid: "bg-green-100", part_paid: "bg-amber-100", pending: "bg-red-100" };
// Purple marks winners, so it is not mistaken for a payment colour. The star says it without colour.
const won = "bg-violet-700 text-white";

function Star({ label }: { label: string }) {
  return (
    <span role="img" aria-label={label} className="ml-1">
      ★
    </span>
  );
}

/** Laid out like the old workbook: one column per month, one row per seat. */
export function MonthGrid({
  months,
  seats,
  bills,
  labels,
}: {
  months: Month[];
  seats: Seat[];
  bills: Bill[];
  labels: Map<string, string>;
}) {
  const byCell = new Map(bills.map((b) => [`${b.month_id}:${b.seat_id}`, b]));
  const winners = new Set(months.map((m) => m.winner_seat_id));
  const rows: [string, (m: Month) => string][] = [
    [
      t.month.winner,
      // A collector cannot see other seats, so theirs may not include the winner.
      (m) => labels.get(m.winner_seat_id) ?? "-",
    ],
    [t.month.auction, (m) => (m.type === "company" ? t.month.company : formatINR(m.auction_paise))],
    [t.month.payout, (m) => formatINR(m.payout_paise)],
    [t.preview.kasir, (m) => formatINR(m.kasir_paise)],
    [t.preview.due, (m) => formatINR(m.due_paise)],
    [t.money.collected, (m) => formatINR(sum(bills.filter((b) => b.month_id === m.id), (b) => b.paid_paise))],
    [t.money.pending, (m) => formatINR(sum(bills.filter((b) => b.month_id === m.id), (b) => b.balance_paise))],
  ];

  return (
    <div className="overflow-x-auto rounded-2xl border bg-card p-2 shadow-sm">
      <table className="border-collapse text-sm">
        <thead>
          <tr>
            <th className={head} />
            {months.map((m) => (
              <th key={m.id} className={cell}>
                <Link href={`/months/${m.id}`} className="block py-2 underline">
                  {m.month_number}. {formatMonth(m.month_date)}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value], row) => (
            <tr key={label}>
              <th className={head}>{label}</th>
              {months.map((m) => (
                // The first row is the winner.
                <td key={m.id} className={row === 0 ? `${cell} ${won} font-bold` : cell}>
                  {value(m)}
                </td>
              ))}
            </tr>
          ))}
          {seats.map((seat) => (
            <tr key={seat.id}>
              <th className={winners.has(seat.id) ? `${head} ${won}` : head}>
                {labels.get(seat.id)}
                {winners.has(seat.id) && <Star label={t.month.winner} />}
              </th>
              {months.map((m) => {
                const bill = byCell.get(`${m.id}:${seat.id}`);
                const winner = m.winner_seat_id === seat.id;
                return (
                  <td
                    key={m.id}
                    className={`${cell} ${bill ? tone[bill.status] : ""} ${winner ? "font-bold ring-3 ring-violet-700 ring-inset" : ""}`}
                  >
                    {winner && <Star label={t.month.winner} />}{" "}
                    {bill && `${formatINR(bill.paid_paise)} ${t.money.status[bill.status]}`}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
