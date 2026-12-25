import { ReasonForm } from "@/components/reason-form";
import { formatINR } from "@/lib/calc/money";
import { formatDate } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import type { FormState } from "@/lib/forms";

export type MoneyRow = {
  id: string;
  amount_paise: number;
  /** The part of a payment that went to the bills being looked at. */
  applied_paise?: number;
  paid_on: string;
  mode: "cash" | "gpay" | "bank" | "imported";
  reference: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
};

/** Payments or payouts. Cancelled ones stay listed, struck through. */
export function ReceiptList({
  rows,
  cancel,
}: {
  rows: MoneyRow[];
  cancel?: { title: string; action: (id: string, s: FormState, f: FormData) => Promise<FormState> };
}) {
  return (
    <ul className="grid gap-2">
      {rows.map((row) => (
        <li key={row.id} className="rounded-lg border p-3">
          <p className={row.cancelled_at ? "text-muted-foreground line-through" : "font-medium"}>
            {formatINR(row.applied_paise ?? row.amount_paise)}
            {row.applied_paise !== undefined && row.applied_paise !== row.amount_paise &&
              ` (${t.money.partOf(formatINR(row.amount_paise))})`}
            , {row.mode === "imported" ? t.money.imported : t.money.modes[row.mode]}, {formatDate(row.paid_on)}
            {row.reference && `, ${row.reference}`}
          </p>
          {row.cancelled_at ? (
            <p className="text-sm text-destructive">
              {t.money.cancelled}: {row.cancel_reason}
            </p>
          ) : (
            cancel && <ReasonForm title={cancel.title} action={cancel.action.bind(null, row.id)} />
          )}
        </li>
      ))}
    </ul>
  );
}
