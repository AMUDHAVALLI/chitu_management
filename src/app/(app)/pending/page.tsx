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
      <h1 className="text-2xl font-bold">{t.pending.title}</h1>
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

      <p data-testid="pending-total">
        {t.pending.total}: <strong>{formatINR(sum(payers, (p) => p.totalPaise))}</strong>
      </p>
      {payers.length === 0 && <p className="text-muted-foreground">{t.pending.none}</p>}

      <ul className="grid gap-2">
        {payers.map((payer) => (
          <li key={payer.id} className="grid gap-1 rounded-lg border p-3" data-testid="payer">
            <p className="flex justify-between gap-2 font-semibold">
              <Link href={`/collect/${payer.id}`} className="underline">
                {payer.name}
              </Link>
              <span>{formatINR(payer.totalPaise)}</span>
            </p>
            {phones.get(payer.id) && (
              <a href={`tel:${phones.get(payer.id)}`} className="text-sm underline">
                {t.pending.call} {phones.get(payer.id)}
              </a>
            )}
            <ul className="text-sm">
              {payer.bills.map((bill) => (
                <li key={bill.id} className="flex justify-between gap-2">
                  <span>
                    {bill.group_name}, {t.seats.seat(bill.seat_number)}, {formatMonth(bill.month_date)}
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
