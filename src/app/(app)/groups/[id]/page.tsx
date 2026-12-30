import { Armchair, CalendarDays, Gavel, Percent, UserPlus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Empty } from "@/components/empty";
import { Bar, Hero, HeroStat } from "@/components/hero";
import { SectionTitle } from "@/components/section-title";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requireUser } from "@/lib/auth";
import { fetchBills, sum } from "@/lib/bills";
import { formatINR, formatPercent } from "@/lib/calc/money";
import { formatMonth } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { seatLabels } from "@/lib/seat-label";
import { createClient } from "@/lib/supabase/server";
import {
  assignSeats,
  deleteDraftGroup,
  removeRate,
  saveGroupSettings,
  saveRate,
  saveSeat,
} from "../actions";
import { RoundingSelect } from "../rounding-select";
import { MonthGrid } from "./month-grid";
import { Preview } from "./preview";

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const user = await requireUser();
  const isOwner = user.role === "owner";
  const { id } = await params;
  const supabase = await createClient();

  const { data: group } = await supabase.from("groups").select("*").eq("id", id).maybeSingle();
  if (!group) notFound();

  const [seatResult, memberResult, collectorResult, rateResult, monthResult, bills] = await Promise.all([
    supabase.from("seats").select("*").eq("group_id", group.id).order("seat_number"),
    supabase.from("members").select("id, member_no, name").order("name"),
    supabase.from("profiles").select("id, name").eq("role", "collector").order("name"),
    supabase.from("commission_rates").select("*").eq("group_id", group.id).order("from_month_number"),
    supabase.from("months").select("*").eq("group_id", group.id).order("month_number"),
    fetchBills(supabase, { groupId: group.id }),
  ]);
  if (seatResult.error) throw new Error(seatResult.error.message);
  const seats = seatResult.data;
  const members = memberResult.data ?? [];
  const collectors = collectorResult.data ?? [];
  const rates = rateResult.data ?? [];
  if (monthResult.error) throw new Error(monthResult.error.message);
  const months = monthResult.data;
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const labels = seatLabels(seats, members);
  const collectorName = new Map(collectors.map((c) => [c.id, c.name]));
  const filled = seats.filter((s) => s.member_id).length;

  const memberOptions = members.map((m) => (
    <option key={m.id} value={m.id}>
      {m.name} ({t.members.code(m.member_no)})
    </option>
  ));

  return (
    <>
      <Hero
        title={group.name}
        eyebrow={`${formatMonth(group.start_month)}, ${t.groups.dueDay}: ${group.due_day}`}
        badge={t.groups.status[group.status]}
      >
        <div className="grid grid-cols-2 gap-2">
          <HeroStat label={t.groups.chitValue} value={formatINR(group.chit_value_paise)} />
          <HeroStat label={t.groups.progressLabel} value={t.dashboard.progress(months.length, group.seat_count)} />
        </div>
        <Bar value={months.length} max={group.seat_count} />
        {isOwner && <p className="text-sm">{t.groups.seatsFilled(filled, group.seat_count)}</p>}
      </Hero>

      {isOwner && months.length < group.seat_count && (
        <Link href={`/groups/${group.id}/auction`} className={buttonVariants()}>
          {t.auction.button(months.length + 1)}
        </Link>
      )}

      <SectionTitle icon={CalendarDays}>{t.month.grid}</SectionTitle>
      {months.length === 0 ? (
        <Empty icon={Gavel}>{t.month.noMonths}</Empty>
      ) : (
        <>
          <p className="panel text-sm" data-testid="group-totals">
            {t.money.billed}: <strong>{formatINR(sum(bills, (b) => b.amount_paise))}</strong>,{" "}
            {t.money.collected}: <strong className="text-green-700">{formatINR(sum(bills, (b) => b.paid_paise))}</strong>,{" "}
            {t.money.pending}: <strong className="text-rose-700">{formatINR(sum(bills, (b) => b.balance_paise))}</strong>
          </p>
          <MonthGrid labels={labels} months={months} seats={seats} bills={bills} />
        </>
      )}

      {isOwner && group.status === "draft" && (
        <Preview
          terms={{
            chitValuePaise: group.chit_value_paise,
            seatCount: group.seat_count,
            rounding: group.rounding,
            roundingUnitPaise: group.rounding_unit_paise,
          }}
          rates={rates.map((r) => ({ fromMonthNumber: r.from_month_number, rateBps: r.rate_bps }))}
          companyMonth={group.company_month_number}
        />
      )}

      {isOwner && filled < group.seat_count && (
        <section className="grid gap-2 panel">
          <SectionTitle icon={UserPlus}>{t.seats.quickAdd}</SectionTitle>
          <ActionForm action={assignSeats} submit={t.common.add}>
            <input type="hidden" name="groupId" value={group.id} />
            <Field label={t.seats.member}>
              <NativeSelect name="memberId" defaultValue="">
                <option value="">{t.common.none}</option>
                {memberOptions}
              </NativeSelect>
            </Field>
            <Field label={t.seats.count}>
              <Input name="count" inputMode="numeric" defaultValue="1" />
            </Field>
          </ActionForm>
        </section>
      )}

      <SectionTitle icon={Armchair}>{t.seats.title}</SectionTitle>
      <ul className="grid gap-2">
        {seats.map((seat) => {
          const holder = seat.member_id ? memberName.get(seat.member_id)! : t.seats.empty;
          const details = [
            seat.collected_through && `${t.seats.paidThrough}: ${memberName.get(seat.collected_through)}`,
            isOwner && seat.collector_id && `${t.seats.collector}: ${collectorName.get(seat.collector_id)}`,
            group.company_seat_id === seat.id && t.groups.companySeat,
          ].filter(Boolean);
          const summary = (
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <span
                className={`flex size-12 shrink-0 items-center justify-center rounded-full text-center text-xs font-bold ${
                  seat.member_id ? "bg-secondary text-primary" : "border border-dashed text-muted-foreground"
                }`}
              >
                {seat.member_id ? (
                  labels.get(seat.id)
                ) : (
                  <>
                    <span className="sr-only">{labels.get(seat.id)}</span>
                    <span aria-hidden="true">{seat.seat_number}</span>
                  </>
                )}
              </span>
              <span className="min-w-0">
                <span className={`block truncate ${seat.member_id ? "font-semibold" : "text-muted-foreground"}`}>{holder}</span>
                {details.length > 0 && <span className="block text-sm text-muted-foreground">{details.join(", ")}</span>}
              </span>
            </span>
          );
          return (
            <li key={seat.id} className="panel" data-testid={`seat-${seat.seat_number}`}>
              {!isOwner ? (
                summary
              ) : (
                <details>
                  <summary className="cursor-pointer py-1">{summary}</summary>
                  <div className="pt-3">
                    {/* The key resets the fields when the saved values change. */}
                    <ActionForm
                      key={`${seat.member_id}-${seat.collected_through}-${seat.collector_id}`}
                      action={saveSeat.bind(null, group.id)}
                      submit={t.common.save}
                    >
                      <input type="hidden" name="seatId" value={seat.id} />
                      <Field label={t.seats.member}>
                        <NativeSelect name="memberId" defaultValue={seat.member_id ?? ""}>
                          <option value="">{t.seats.empty}</option>
                          {memberOptions}
                        </NativeSelect>
                      </Field>
                      <Field label={t.seats.paidThrough}>
                        <NativeSelect name="collectedThrough" defaultValue={seat.collected_through ?? ""}>
                          <option value="">{t.common.none}</option>
                          {memberOptions}
                        </NativeSelect>
                      </Field>
                      {months.length > 0 && (
                        <Field label={t.seats.transferReason}>
                          <Input name="reason" />
                        </Field>
                      )}
                      <Field label={t.seats.collector}>
                        <NativeSelect name="collectorId" defaultValue={seat.collector_id ?? ""}>
                          <option value="">{t.common.none}</option>
                          {collectors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </NativeSelect>
                      </Field>
                    </ActionForm>
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ul>

      {isOwner && (
        <>
          <section className="grid gap-2 panel">
            <SectionTitle icon={Percent}>{t.rates.title}</SectionTitle>
            {rates.map((rate) => (
              <div key={rate.id} className="grid gap-2">
                <p>{t.rates.row(formatPercent(rate.rate_bps), rate.from_month_number)}</p>
                {rate.from_month_number > 1 && (
                  <ActionForm
                    action={removeRate.bind(null, group.id, rate.id)}
                    submit={t.common.remove}
                    variant="outline"
                  />
                )}
              </div>
            ))}
            <details>
              <summary className="cursor-pointer py-1 font-medium">{t.rates.add}</summary>
              <div className="pt-3">
                <ActionForm action={saveRate} submit={t.common.save}>
                  <input type="hidden" name="groupId" value={group.id} />
                  <Field label={t.rates.fromMonth}>
                    <Input name="fromMonth" inputMode="numeric" />
                  </Field>
                  <Field label={t.groups.commission}>
                    <Input name="commission" inputMode="decimal" />
                  </Field>
                </ActionForm>
              </div>
            </details>
          </section>

          <details className="panel">
            <summary className="cursor-pointer py-1 font-medium">{t.groups.settings}</summary>
            <div className="grid gap-4 pt-3">
              <ActionForm action={saveGroupSettings} submit={t.common.save}>
                <input type="hidden" name="groupId" value={group.id} />
                <Field label={t.groups.name}>
                  <Input name="name" defaultValue={group.name} />
                </Field>
                <Field label={t.groups.startMonth}>
                  <Input name="startMonth" type="month" defaultValue={group.start_month.slice(0, 7)} />
                </Field>
                <Field label={t.groups.dueDay}>
                  <Input name="dueDay" inputMode="numeric" defaultValue={group.due_day} />
                </Field>
                <Field label={t.groups.rounding}>
                  <RoundingSelect value={group.rounding} />
                </Field>
                <Field label={t.groups.companyMonth}>
                  <Input
                    name="companyMonth"
                    inputMode="numeric"
                    defaultValue={group.company_month_number ?? ""}
                  />
                </Field>
                <Field label={t.groups.companySeat}>
                  <NativeSelect name="companySeatId" defaultValue={group.company_seat_id ?? ""}>
                    <option value="">{t.common.none}</option>
                    {seats.map((s) => (
                      <option key={s.id} value={s.id}>
                        {labels.get(s.id)}{" "}
                        {s.member_id ? memberName.get(s.member_id) : t.seats.empty}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </ActionForm>

              {group.status === "draft" && (
                <ActionForm
                  action={deleteDraftGroup.bind(null, group.id)}
                  submit={t.groups.delete}
                  variant="destructive"
                >
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="confirm" value="yes" className="size-5" />
                    {t.groups.deleteConfirm}
                  </label>
                </ActionForm>
              )}
            </div>
          </details>
        </>
      )}
    </>
  );
}
