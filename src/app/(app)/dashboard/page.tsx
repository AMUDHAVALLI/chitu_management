import { Clock, FileText, HandCoins, MessageCircle } from "lucide-react";
import Link from "next/link";
import { Bar } from "@/components/hero";
import { requireOwner } from "@/lib/auth";
import { fetchBills } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { formatMonth, todayIST } from "@/lib/dates";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { dashboard } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

const TONES = {
  plain: "text-foreground",
  warn: "text-amber-700",
  alert: "text-rose-700",
};

function Stat({ label, value, id, tone = "plain" }: { label: string; value: string; id?: string; tone?: keyof typeof TONES }) {
  return (
    <div className="panel" data-testid={id}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`text-xl font-bold tabular-nums ${TONES[tone]}`}>{value}</p>
    </div>
  );
}

function Shortcut({
  href,
  label,
  icon: Icon,
}: {
  href: "/collect" | "/pending" | "/reminders" | "/reports";
  label: string;
  icon: typeof Clock;
}) {
  return (
    <Link href={href} className="grid content-start justify-items-center gap-2 py-1 text-center text-xs font-semibold">
      <span className="rounded-2xl bg-secondary p-3 text-gold-dark">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      {label}
    </Link>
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
      <h1 className="sr-only">{t.dashboard.title}</h1>

      <div>
        <section className="hero grid gap-3 pb-14">
          <h2 className="text-sm font-semibold text-gold-light">{t.dashboard.thisMonth(label)}</h2>
          <p data-testid="month-pending">
            <span className="block text-sm opacity-80">{t.money.pending}</span>{" "}
            <strong className="text-4xl text-gold-light tabular-nums">{formatINR(figures.thisMonth.pendingPaise)}</strong>
          </p>
          <Bar value={figures.thisMonth.collectedPaise} max={figures.thisMonth.billedPaise} />
          <p className="text-sm" data-testid="month-collected">
            <span className="opacity-80">{t.money.collected}</span>{" "}
            <strong className="tabular-nums">{formatINR(figures.thisMonth.collectedPaise)}</strong>{" "}
            <span className="opacity-80">{t.dashboard.collectedOf(formatINR(figures.thisMonth.billedPaise))}</span>
          </p>
        </section>
        <nav className="panel relative mx-3 -mt-9 grid grid-cols-4 gap-1 px-2 shadow-md">
          <Shortcut href="/collect" label={t.nav.collect} icon={HandCoins} />
          <Shortcut href="/pending" label={t.pending.title} icon={Clock} />
          <Shortcut href="/reminders" label={t.dashboard.reminders} icon={MessageCircle} />
          <Shortcut href="/reports" label={t.reports.title} icon={FileText} />
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat id="all-pending" tone="warn" label={t.dashboard.allPending} value={formatINR(figures.pendingPaise)} />
        <Stat id="overdue" tone="alert" label={t.dashboard.overdue} value={formatINR(figures.overduePaise)} />
      </div>

      <h2 className="text-lg font-semibold">{t.dashboard.groups}</h2>
      <ul className="grid gap-2">
        {figures.groups.map((group) => (
          <li key={group.id} data-testid="group-progress">
            <Link href={`/groups/${group.id}`} className="grid gap-2 panel">
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold text-primary">{group.name}</span>
                <span className="shrink-0 rounded-full bg-secondary px-3 py-0.5 text-xs font-semibold text-gold-dark">
                  {t.dashboard.progress(group.held, group.seat_count)}
                </span>
              </span>
              <span aria-hidden="true" className="flex gap-px">
                {Array.from({ length: group.seat_count }, (_, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${i < group.held ? "bg-gold" : "bg-muted"}`} />
                ))}
              </span>
              <span className="text-sm text-muted-foreground">
                {t.money.collected} {formatINR(group.collectedPaise)}, {t.money.pending}{" "}
                {formatINR(group.pendingPaise)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="text-lg font-semibold">{t.dashboard.payoutsDue}</h2>
      {figures.payoutsDue.length === 0 && <p className="text-muted-foreground">{t.dashboard.noPayouts}</p>}
      <ul className="grid gap-2" data-testid="payouts-due">
        {figures.payoutsDue.map((payout) => (
          <li key={payout.monthId}>
            <Link href={`/months/${payout.monthId}`} className="flex justify-between gap-2 panel">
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
    </>
  );
}
