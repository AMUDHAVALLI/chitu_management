import { Banknote, ChevronLeft, ReceiptText } from "lucide-react";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AuctionForm } from "@/components/auction-form";
import { Field } from "@/components/field";
import { Figures } from "@/components/figures";
import { PaymentFields } from "@/components/payment-fields";
import { ReasonForm } from "@/components/reason-form";
import { ReceiptList } from "@/components/receipt-list";
import { StatusBadge } from "@/components/status-badge";
import { Bar, Hero, HeroStat } from "@/components/hero";
import { SectionTitle } from "@/components/section-title";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth";
import { fetchBills, sum } from "@/lib/bills";
import { formatINR, paiseToInput } from "@/lib/calc/money";
import { formatDate, formatMonth, todayIST } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { billLabel, seatLabels } from "@/lib/seat-label";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { cancelPayout, closeMonth, correctMonth, recordPayout, reopenMonth } from "../../money-actions";

export default async function MonthPage({ params }: PageProps<"/months/[id]">) {
  const user = await requireUser();
  const isOwner = user.role === "owner";
  const { id } = await params;
  const supabase = await createClient();

  const { data: month } = await supabase.from("months").select("*").eq("id", id).maybeSingle();
  if (!month) notFound();

  const [group, seats, members, others, payouts, bills] = await Promise.all([
    supabase.from("groups").select("*").eq("id", month.group_id).single(),
    supabase.from("seats").select("id, seat_number, member_id").eq("group_id", month.group_id).order("seat_number"),
    supabase.from("members").select("id, member_no, name"),
    supabase.from("months").select("winner_seat_id").eq("group_id", month.group_id).neq("id", month.id),
    supabase.from("payouts").select("*").eq("month_id", month.id).order("created_at"),
    fetchBills(supabase, { monthId: month.id }),
  ]);
  if (!group.data || !seats.data) throw new Error("Could not load the month.");

  const names = new Map(members.data?.map((m) => [m.id, m.name]));
  const labels = seatLabels(seats.data, members.data ?? []);
  // The winner is named as they were billed, even if the seat has since moved.
  const winnerBill = bills.find((b) => b.seat_id === month.winner_seat_id);
  const winnerSeat = seats.data.find((s) => s.id === month.winner_seat_id);
  const winner = winnerSeat
    ? `${winnerBill ? billLabel(winnerBill) : labels.get(winnerSeat.id)}: ${winnerBill?.member_name ?? names.get(winnerSeat.member_id!) ?? ""}`
    : "";

  const paidOut = sum(payouts.data?.filter((p) => !p.cancelled_at) ?? [], (p) => p.amount_paise);
  const left = month.payout_paise - paidOut;
  const open = month.status === "open";

  const won = new Set(others.data?.map((m) => m.winner_seat_id));
  const reserved =
    (group.data.company_month_number ?? 0) > month.month_number ? group.data.company_seat_id : null;
  const eligible = seats.data.filter((s) => !won.has(s.id) && s.id !== reserved);

  return (
    <>
      <Link href={`/groups/${group.data.id}`} className="flex items-center gap-1 font-semibold text-primary">
        <ChevronLeft aria-hidden="true" className="size-5" />
        {group.data.name}
      </Link>
      <Hero
        title={t.month.heading(month.month_number, formatMonth(month.month_date))}
        badge={open ? t.month.open : t.month.closed}
      >
        <div className="grid grid-cols-2 gap-2">
          <HeroStat label={t.preview.payout} value={formatINR(month.payout_paise)} />
          <HeroStat label={t.preview.due} value={formatINR(month.due_paise)} />
        </div>
        <Bar value={sum(bills, (b) => b.paid_paise)} max={sum(bills, (b) => b.amount_paise)} />
      </Hero>

      {month.source === "import" && (
        <p className="rounded-lg bg-amber-100 p-3 text-sm">
          {month.calculated_due_paise !== null && month.calculated_due_paise !== month.due_paise
            ? t.import.importedNote(formatINR(month.calculated_due_paise))
            : t.import.imported}
        </p>
      )}

      <section className="grid gap-2 panel">
        {isOwner && (
          <p>
            {t.month.winner}: <strong>{winner}</strong>
          </p>
        )}
        <p>
          {month.type === "company"
            ? t.month.company
            : `${t.month.auction}: ${formatINR(month.auction_paise)}`}
          , {t.month.due}: {formatDate(month.due_date)}
        </p>
        <Figures
          figures={{
            payoutPaise: month.payout_paise,
            commissionPaise: month.commission_paise,
            duePaise: month.due_paise,
            kasirPaise: month.kasir_paise,
            roundingDiffPaise: month.rounding_diff_paise,
          }}
        />
      </section>

      <section className="grid gap-2 panel">
        <SectionTitle icon={ReceiptText}>{t.month.bills}</SectionTitle>
        <p data-testid="month-totals">
          {t.money.collected}: <strong>{formatINR(sum(bills, (b) => b.paid_paise))}</strong>,{" "}
          {t.money.pending}: <strong>{formatINR(sum(bills, (b) => b.balance_paise))}</strong>
        </p>
        <Link href={`/collect?group=${group.data.id}`} className={cn(buttonVariants({ variant: "outline" }))}>
          {t.month.collect}
        </Link>
        <ul className="grid divide-y">
          {bills.map((bill) => (
            <li key={bill.id} className="flex items-center justify-between gap-2 py-2">
              <Link href={`/collect/${bill.payer_id}`} className="truncate py-1 font-medium">
                {billLabel(bill)} {bill.member_name}
              </Link>
              <StatusBadge status={bill.status} />
            </li>
          ))}
        </ul>
      </section>

      {isOwner && (
        <>
          <section className="grid gap-3 panel">
            <SectionTitle icon={Banknote}>{t.month.payouts}</SectionTitle>
            <p data-testid="payout-totals">
              {t.month.paidOut}: <strong>{formatINR(paidOut)}</strong>, {t.month.leftToPay}:{" "}
              <strong>{formatINR(left)}</strong>
            </p>
            <ReceiptList
              rows={payouts.data ?? []}
              cancel={open ? { title: t.money.cancelPayout, action: cancelPayout } : undefined}
            />
            {open && left > 0 && (
              <ActionForm
                key={paidOut}
                action={recordPayout.bind(null, month.id)}
                submit={t.month.recordPayout}
              >
                <input type="hidden" name="requestId" value={randomUUID()} />
                <Field label={t.collect.amount}>
                  <Input name="amount" inputMode="decimal" defaultValue={paiseToInput(left)} />
                </Field>
                <PaymentFields today={todayIST()} />
              </ActionForm>
            )}
          </section>

          {open ? (
            <>
              {left === 0 && <ActionForm action={closeMonth.bind(null, month.id)} submit={t.month.close} />}
              <details className="panel">
                <summary className="cursor-pointer py-1 font-medium">{t.auction.correctTitle}</summary>
                <div className="pt-3">
                  {month.source === "import" && <p className="pb-2 text-destructive">{t.import.correctWarning}</p>}
                  <AuctionForm
                    key={`${month.winner_seat_id}-${month.auction_paise}`}
                    action={correctMonth.bind(null, month.id)}
                    submit={t.auction.correct}
                    terms={{
                      chitValuePaise: month.chit_value_paise,
                      seatCount: group.data.seat_count,
                      rounding: month.rounding,
                      roundingUnitPaise: month.rounding_unit_paise,
                    }}
                    rateBps={month.commission_bps}
                    company={month.type === "company"}
                    // The company month lists the current seat first so it stays selected.
                    seats={(month.type === "company"
                      ? [...eligible].sort((a) => (a.id === month.winner_seat_id ? -1 : 1))
                      : eligible
                    ).map((s) => ({
                      id: s.id,
                      label: `${labels.get(s.id)}: ${names.get(s.member_id!) ?? ""}`,
                    }))}
                    winner={month.winner_seat_id}
                    auction={month.type === "auction" ? paiseToInput(month.auction_paise) : ""}
                    askReason
                  />
                </div>
              </details>
            </>
          ) : (
            <ReasonForm title={t.month.reopen} action={reopenMonth.bind(null, month.id)} />
          )}
        </>
      )}
    </>
  );
}
