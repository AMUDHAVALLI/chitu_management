import { PartyPopper, Phone } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Empty } from "@/components/empty";
import { Hero } from "@/components/hero";
import Link from "next/link";
import { Field } from "@/components/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { requireUser } from "@/lib/auth";
import { fetchBills, sum } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { formatMonth, todayIST } from "@/lib/dates";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { billLabel } from "@/lib/seat-label";
import { pendingByPayer } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

export default async function PendingPage({ searchParams }: PageProps<"/pending">) {
  await requireUser();
  const { group } = await searchParams;
  const groupId = typeof group === "string" && /^[0-9a-f-]{36}$/.test(group) ? group : "";

  const supabase = await createClient();
  const [groups, bills, members] = await Promise.all([
    supabase.from("groups").select("id, name").order("name"),
    fetchBills(supabase, { groupId: groupId || undefined }),
    fetchAll((a, b) => supabase.from("members").select("id, phone").order("id").range(a, b)),
  ]);
  const phones = new Map(members.map((m) => [m.id, m.phone]));
  const payers = pendingByPayer(bills);
  const today = todayIST();

  return (
    <>
      <Hero title={t.pending.title}>
        <p data-testid="pending-total">
          <span className="block text-sm opacity-80">{t.pending.total}:</span>{" "}
          <strong className="text-4xl tabular-nums">{formatINR(sum(payers, (p) => p.totalPaise))}</strong>
        </p>
      </Hero>
      <form className="grid gap-2">
        <Field label={t.collect.group}>
          <NativeSelect name="group" defaultValue={groupId}>
            <option value="">{t.collect.allGroups}</option>
            {groups.data?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit" variant="outline">
          {t.collect.show}
        </Button>
      </form>


      {payers.length === 0 && <Empty icon={PartyPopper}>{t.pending.none}</Empty>}

      <ul className="grid gap-2">
        {payers.map((payer) => (
          <li key={payer.id} className="grid gap-1 panel" data-testid="payer">
            <p className="flex items-center gap-3 font-semibold">
              <Avatar name={payer.name} />
              <Link href={`/collect/${payer.id}`} className="min-w-0 flex-1 truncate text-primary">
                {payer.name}
              </Link>
              <span className="text-lg text-rose-700 tabular-nums">{formatINR(payer.totalPaise)}</span>
            </p>
            {phones.get(payer.id) && (
              <a href={`tel:${phones.get(payer.id)}`} className="flex w-fit items-center gap-2 rounded-full bg-secondary px-4 py-2 text-sm font-semibold text-primary">
                <Phone aria-hidden="true" className="size-4" />
                {t.pending.call} {phones.get(payer.id)}
              </a>
            )}
            <ul className="text-sm">
              {payer.bills.map((bill) => (
                <li key={bill.id} className="flex justify-between gap-2">
                  <span>
                    {bill.group_name}, {billLabel(bill)}, {formatMonth(bill.month_date)}
                    {bill.member_id !== payer.id && `, ${bill.member_name}`}{" "}
                    {bill.due_date < today && <Badge variant="destructive">{t.pending.overdue}</Badge>}
                  </span>
                  <span>{formatINR(bill.balance_paise)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
