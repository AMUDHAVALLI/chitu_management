import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CopyButton } from "@/components/copy-button";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { formatINR, paiseToInput } from "@/lib/calc/money";
import { formatDate, formatMonth } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { billLabel } from "@/lib/seat-label";
import { upiLink } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { referrer: "no-referrer" };

type BillPage = {
  member_id: string;
  name: string;
  upi_id: string;
  upi_payee_name: string;
  bills: {
    group_name: string;
    seat_number: number;
    member_no: number;
    member_seat: number | null;
    month_date: string;
    due_date: string;
    member_id: string;
    member_name: string;
    paid_paise: number;
    balance_paise: number;
  }[];
};

export default async function BillPageView({ params }: PageProps<"/bill/[token]">) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("bill_page", { p_token: token });
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const page = data as unknown as BillPage;

  const total = page.bills.reduce((s, b) => s + b.balance_paise, 0);
  const pay = total > 0 && page.upi_id ? upiLink(page.upi_id, page.upi_payee_name, total, `Chit dues ${page.name}`) : null;
  const qr = pay ? await QRCode.toDataURL(pay, { width: 480, margin: 2 }) : null;

  return (
    <main className="mx-auto grid max-w-md gap-4 p-4">
      <Logo className="size-24 justify-self-center" />
      <header className="hero grid gap-1">
        <h1 className="text-xl font-bold">{page.name}</h1>
        <p data-testid="bill-total">
          <span className="block text-sm opacity-80">{total > 0 ? t.billPage.total : t.pending.none}</span>{" "}
          {total > 0 && <strong className="text-4xl text-gold-light tabular-nums">{formatINR(total)}</strong>}
        </p>
      </header>

      <ul className="grid gap-2">
        {page.bills.map((bill, i) => (
          <li key={i} className="flex justify-between gap-2 panel">
            <span>
              {bill.group_name}, {billLabel(bill)}, {formatMonth(bill.month_date)}
              {bill.member_id !== page.member_id && ` (${bill.member_name})`}
              <span className="block text-sm text-muted-foreground">
                {t.month.due}: {formatDate(bill.due_date)}
                {bill.paid_paise > 0 && `, ${t.money.paid} ${formatINR(bill.paid_paise)}`}
              </span>
            </span>
            <strong>{formatINR(bill.balance_paise)}</strong>
          </li>
        ))}
      </ul>

      {pay && qr && (
        <section className="grid justify-items-center gap-2 text-center">
          <a href={pay} className={cn(buttonVariants(), "w-full")}>
            {t.billPage.pay(formatINR(total))}
          </a>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made on the server */}
          <img src={qr} alt={t.billPage.qr} className="w-64" />
          <p className="text-sm break-all">
            {t.billPage.upi}: <span className="select-all font-semibold">{page.upi_id}</span>
          </p>
          <div className="grid w-full grid-cols-2 gap-2">
            <CopyButton value={page.upi_id} label={t.billPage.copyUpi} />
            <CopyButton value={paiseToInput(total)} label={t.billPage.copyAmount} />
          </div>
          {total > 200000 && <p className="rounded-lg bg-muted p-3 text-sm">{t.billPage.overLimit}</p>}
        </section>
      )}
      {total > 0 && <p className="rounded-lg bg-amber-100 p-3 text-sm">{t.billPage.confirmNote}</p>}
    </main>
  );
}
