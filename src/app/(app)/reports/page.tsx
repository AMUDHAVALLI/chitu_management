import { CalendarDays, Clock, Percent, UserRound } from "lucide-react";
import { SectionTitle } from "@/components/section-title";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requireOwner } from "@/lib/auth";
import { formatMonth } from "@/lib/dates";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";

/** A plain GET form: the browser downloads whatever the report address returns. */
function ReportForm({
  kind,
  title,
  icon,
  children,
}: {
  kind: string;
  title: string;
  icon: typeof Clock;
  children?: React.ReactNode;
}) {
  return (
    <form action={`/api/reports/${kind}`} className="grid gap-2 panel" data-testid={`report-${kind}`}>
      <SectionTitle icon={icon}>{title}</SectionTitle>
      {children}
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" name="format" value="pdf">
          {t.reports.pdf}
        </Button>
        <Button type="submit" name="format" value="xlsx" variant="outline">
          {t.reports.excel}
        </Button>
      </div>
    </form>
  );
}

export default async function ReportsPage() {
  await requireOwner();
  const supabase = await createClient();
  const [groups, months, members] = await Promise.all([
    fetchAll((a, b) => supabase.from("groups").select("id, name").order("name").order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("months").select("id, group_id, month_number, month_date").order("month_date", { ascending: false }).order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("members").select("id, name").order("name").order("id").range(a, b)),
  ]);
  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  return (
    <>
      <h1 className="text-2xl font-bold">{t.reports.title}</h1>

      <ReportForm icon={Clock} kind="pending" title={t.reports.pending}>
        <Field label={t.collect.group}>
          <NativeSelect name="group">
            <option value="">{t.collect.allGroups}</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </ReportForm>

      {months.length > 0 && (
        <ReportForm icon={CalendarDays} kind="month" title={t.reports.month_statement}>
          <Field label={t.reports.month}>
            <NativeSelect name="month">
              {months.map((m) => (
                <option key={m.id} value={m.id}>
                  {groupName.get(m.group_id)}: {t.month.heading(m.month_number, formatMonth(m.month_date))}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </ReportForm>
      )}

      <ReportForm icon={Percent} kind="commission" title={t.reports.commission}>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t.reports.from}>
            <Input name="from" type="month" />
          </Field>
          <Field label={t.reports.to}>
            <Input name="to" type="month" />
          </Field>
        </div>
      </ReportForm>

      {members.length > 0 && (
        <ReportForm icon={UserRound} kind="member" title={t.reports.member}>
          <Field label={t.seats.member}>
            <NativeSelect name="member">
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </ReportForm>
      )}
    </>
  );
}
