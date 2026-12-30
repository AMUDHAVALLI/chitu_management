import { Banknote, HandCoins, ReceiptText, Trophy } from "lucide-react";
import { SectionTitle } from "@/components/section-title";
import Link from "next/link";
import { ReceiptList } from "@/components/receipt-list";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth";
import { fetchBills, fetchReceipts, sum, type Bill } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { formatMonth } from "@/lib/dates";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { billLabel } from "@/lib/seat-label";
import type { Database } from "@/lib/supabase/database.types";
import type { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

function BillRows({ bills, memberId }: { bills: Bill[]; memberId: string }) {
  return (
    <ul className="grid gap-1 text-sm">
      {bills.map((bill) => (
        <li key={bill.id} className="flex justify-between gap-2">
          <span>
            {bill.group_name}, {billLabel(bill)}, {formatMonth(bill.month_date)}
            {bill.member_id !== memberId && `, ${bill.member_name}`}: {formatINR(bill.amount_paise)}
            {bill.status === "part_paid" && `, ${t.money.pending} ${formatINR(bill.balance_paise)}`}
          </span>
          <StatusBadge status={bill.status} />
        </li>
      ))}
    </ul>
  );
}

/** Balance, wins, dues, payments and payouts. A collector sees only their seats. */
export async function MemberHistory({
  supabase,
  memberId,
  user,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  memberId: string;
  user: CurrentUser;
}) {
  const bills = await fetchBills(supabase, { partyId: memberId });
  const own = bills.filter((b) => b.member_id === memberId);
  const others = bills.filter((b) => b.member_id !== memberId);
  const open = bills.filter((b) => b.balance_paise > 0);
  const paid = bills.filter((b) => b.balance_paise === 0);

  // A win is a month whose winning seat was billed to this member.
  const billBySeat = new Map(own.map((b) => [`${b.month_id}:${b.seat_id}`, b]));
  const monthIds = [...new Set(own.map((b) => b.month_id))];
  const wins: { month: Database["public"]["Tables"]["months"]["Row"]; bill: Bill }[] = [];
  for (let i = 0; i < monthIds.length; i += 100) {
    const chunk = monthIds.slice(i, i + 100);
    const months = await fetchAll((a, b) =>
      supabase.from("months").select("*").in("id", chunk).order("month_date").order("id").range(a, b),
    );
    wins.push(
      ...months.flatMap((m) => {
        const bill = billBySeat.get(`${m.id}:${m.winner_seat_id}`);
        return bill ? [{ month: m, bill }] : [];
      }),
    );
  }

  const receipts = await fetchReceipts(supabase, bills.map((b) => b.id));
  const payouts =
    user.role === "owner" && wins.length
      ? await fetchAll((a, b) =>
          supabase
            .from("payouts")
            .select("*")
            .in("month_id", wins.map((w) => w.month.id))
            .order("paid_on")
            .order("id")
            .range(a, b),
        )
      : [];

  return (
    <>
      <section className="panel" data-testid="balance">
        <p className="text-sm text-muted-foreground">{t.member.balance}</p>
        <p className="text-2xl font-bold">{formatINR(sum(own, (b) => b.balance_paise))}</p>
        {others.length > 0 && (
          <p>
            {t.member.forOthers}: <strong>{formatINR(sum(others, (b) => b.balance_paise))}</strong>
          </p>
        )}
      </section>
      <Link href={`/collect/${memberId}`} className={cn(buttonVariants())}>
        {t.member.record}
      </Link>

      <SectionTitle icon={Trophy}>{t.member.wins}</SectionTitle>
      {wins.length === 0 && <p className="text-muted-foreground">{t.member.noWins}</p>}
      <ul className="grid gap-2" data-testid="wins">
        {wins.map(({ month, bill }) => (
          <li key={month.id}>
            <Link href={`/months/${month.id}`} className="block panel">
              {bill.group_name}, {billLabel(bill)}, {formatMonth(month.month_date)}:{" "}
              {t.preview.payout} <strong>{formatINR(month.payout_paise)}</strong>
            </Link>
          </li>
        ))}
      </ul>

      <SectionTitle icon={ReceiptText}>{t.member.dues}</SectionTitle>
      {open.length === 0 ? (
        <p className="text-muted-foreground">{t.member.noDues}</p>
      ) : (
        <BillRows bills={open} memberId={memberId} />
      )}
      {paid.length > 0 && (
        <details>
          <summary className="cursor-pointer py-1 font-medium">{t.member.paidBills(paid.length)}</summary>
          <BillRows bills={paid} memberId={memberId} />
        </details>
      )}

      <SectionTitle icon={HandCoins}>{t.money.receipts}</SectionTitle>
      {receipts.length === 0 && <p className="text-muted-foreground">{t.money.noReceipts}</p>}
      <ReceiptList rows={receipts} />

      {payouts.length > 0 && (
        <>
          <SectionTitle icon={Banknote}>{t.member.payouts}</SectionTitle>
          <ReceiptList
            rows={payouts}
          />
        </>
      )}
    </>
  );
}
