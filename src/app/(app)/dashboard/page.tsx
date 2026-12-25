import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth";
import { fetchBills } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { formatMonth, todayIST } from "@/lib/dates";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { dashboard } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

function Stat({ label, value, id }: { label: string; value: string; id?: string }) {
  return (
    <div className="rounded-lg border p-3" data-testid={id}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}

export default async function DashboardPage() {
  await requireOwner();
  const supabase = await createClient();
  const [groups, months, payouts, bills] = await Promise.all([
    fetchAll((a, b) => supabase.from("groups").select("id, name, seat_count").order("name").order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("months").select("*").order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("payouts").select("month_id, amount_paise, cancelled_at").order("id").range(a, b)),
    fetchBills(supabase),
  ]);

  const today = todayIST();
  const label = formatMonth(today);
  const figures = dashboard(today, groups, months, bills, payouts);

  return (
    <>
      <h1 className="text-2xl font-bold">{t.dashboard.title}</h1>

      <h2 className="text-lg font-semibold">{t.dashboard.thisMonth(label)}</h2>
      <div className="grid grid-cols-2 gap-2">
        <Stat id="month-collected" label={t.money.collected} value={formatINR(figures.thisMonth.collectedPaise)} />
        <Stat id="month-pending" label={t.money.pending} value={formatINR(figures.thisMonth.pendingPaise)} />
        <Stat id="all-pending" label={t.dashboard.allPending} value={formatINR(figures.pendingPaise)} />
        <Stat id="overdue" label={t.dashboard.overdue} value={formatINR(figures.overduePaise)} />
      </div>
      <Link href="/pending" className={cn(buttonVariants())}>
        {t.pending.title}
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/reminders" className={cn(buttonVariants({ variant: "outline" }))}>
          {t.reminders.title}
        </Link>
        <Link href="/reports" className={cn(buttonVariants({ variant: "outline" }))}>
          {t.reports.title}
        </Link>
      </div>

      <h2 className="text-lg font-semibold">{t.dashboard.payoutsDue}</h2>
      {figures.payoutsDue.length === 0 && <p className="text-muted-foreground">{t.dashboard.noPayouts}</p>}
      <ul className="grid gap-2" data-testid="payouts-due">
        {figures.payoutsDue.map((payout) => (
          <li key={payout.monthId}>
            <Link href={`/months/${payout.monthId}`} className="flex justify-between gap-2 rounded-lg border p-3">
              <span>
                <span className="font-medium">{payout.winner}</span>
                <span className="block text-sm text-muted-foreground">
                  {payout.groupName}, {t.month.heading(payout.monthNumber, formatMonth(payout.monthDate))}
                </span>
              </span>
              <strong>{formatINR(payout.leftPaise)}</strong>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-2 gap-2">
        <Stat id="commission-month" label={t.dashboard.commissionMonth(label)} value={formatINR(figures.commissionThisMonthPaise)} />
        <Stat id="commission-total" label={t.dashboard.commissionTotal} value={formatINR(figures.commissionTotalPaise)} />
      </div>

      <h2 className="text-lg font-semibold">{t.dashboard.groups}</h2>
      <ul className="grid gap-2">
        {figures.groups.map((group) => (
          <li key={group.id} data-testid="group-progress">
            <Link href={`/groups/${group.id}`} className="grid gap-1 rounded-lg border p-3">
              <span className="flex justify-between gap-2">
                <span className="font-medium">{group.name}</span>
                <span className="text-sm">{t.dashboard.progress(group.held, group.seat_count)}</span>
              </span>
              <progress className="h-2 w-full" value={group.held} max={group.seat_count} />
              <span className="text-sm">
                {t.money.collected} {formatINR(group.collectedPaise)}, {t.money.pending}{" "}
                {formatINR(group.pendingPaise)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
