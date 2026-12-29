import { Clock, FileText, MessageCircle } from "lucide-react";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { fetchBills } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { formatMonth, todayIST } from "@/lib/dates";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { dashboard } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

const TONES = {
  plain: "bg-card",
  warn: "border-amber-200 bg-amber-50 text-amber-950",
  alert: "border-rose-200 bg-rose-50 text-rose-950",
};

function Stat({ label, value, id, tone = "plain" }: { label: string; value: string; id?: string; tone?: keyof typeof TONES }) {
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${TONES[tone]}`} data-testid={id}>
      <p className="text-sm opacity-70">{label}</p>
      <p className="text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function Shortcut({ href, label, icon: Icon }: { href: "/pending" | "/reminders" | "/reports"; label: string; icon: typeof Clock }) {
  return (
    <Link href={href} className="panel grid justify-items-center gap-2 px-2 text-center text-sm font-semibold">
      <span className="rounded-full bg-secondary p-3 text-primary">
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
      <h1 className="text-2xl font-bold">{t.dashboard.title}</h1>

      <section className="grid gap-3 rounded-3xl bg-linear-to-br from-teal-700 to-teal-950 p-5 text-white shadow-lg">
        <h2 className="text-sm font-semibold opacity-80">{t.dashboard.thisMonth(label)}</h2>
        <div data-testid="month-collected">
          <p className="text-sm opacity-80">{t.money.collected}</p>
          <p className="text-3xl font-bold tabular-nums">{formatINR(figures.thisMonth.collectedPaise)}</p>
          <p className="text-sm opacity-80">{t.dashboard.collectedOf(formatINR(figures.thisMonth.billedPaise))}</p>
        </div>
        <progress
          aria-hidden="true"
          className="h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-white [&::-webkit-progress-bar]:bg-white/25 [&::-webkit-progress-value]:bg-white"
          value={figures.thisMonth.collectedPaise}
          max={Math.max(figures.thisMonth.billedPaise, 1)}
        />
        <p data-testid="month-pending">
          {t.money.pending}: <strong className="tabular-nums">{formatINR(figures.thisMonth.pendingPaise)}</strong>
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat id="all-pending" tone="warn" label={t.dashboard.allPending} value={formatINR(figures.pendingPaise)} />
        <Stat id="overdue" tone="alert" label={t.dashboard.overdue} value={formatINR(figures.overduePaise)} />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Shortcut href="/pending" label={t.pending.title} icon={Clock} />
        <Shortcut href="/reminders" label={t.reminders.title} icon={MessageCircle} />
        <Shortcut href="/reports" label={t.reports.title} icon={FileText} />
      </div>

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

      <h2 className="text-lg font-semibold">{t.dashboard.groups}</h2>
      <ul className="grid gap-2">
        {figures.groups.map((group) => (
          <li key={group.id} data-testid="group-progress">
            <Link href={`/groups/${group.id}`} className="grid gap-1 panel">
              <span className="flex justify-between gap-2">
                <span className="font-medium">{group.name}</span>
                <span className="text-sm">{t.dashboard.progress(group.held, group.seat_count)}</span>
              </span>
              <progress
                className="h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
                value={group.held}
                max={group.seat_count}
              />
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
