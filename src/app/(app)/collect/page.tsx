import { PartyPopper } from "lucide-react";
import { Empty } from "@/components/empty";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { Field } from "@/components/field";
import { PAYMENT_MODES } from "@/components/payment-fields";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requireUser } from "@/lib/auth";
import { fetchBills, sum } from "@/lib/bills";
import { formatINR, paiseToInput } from "@/lib/calc/money";
import { fetchAll } from "@/lib/fetch-all";
import { formatMonth, todayIST } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { billLabel } from "@/lib/seat-label";
import { createClient } from "@/lib/supabase/server";
import { recordReceipt } from "../money-actions";

const SHOWN = 100;

export default async function CollectPage({ searchParams }: PageProps<"/collect">) {
  await requireUser();
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const groupId = /^[0-9a-f-]{36}$/.test(one(params.group)) ? one(params.group) : "";
  const status = ["pending", "part_paid", "paid", "all"].includes(one(params.status)) ? one(params.status) : "unpaid";
  const search = one(params.q).trim().toLowerCase();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(one(params.month)) ? one(params.month) : "";
  const mode = one(params.mode) === "gpay" ? "gpay" : one(params.mode) === "bank" ? "bank" : "cash";

  const supabase = await createClient();
  const [groups, all, members] = await Promise.all([
    supabase.from("groups").select("id, name").order("name"),
    fetchBills(supabase, { groupId: groupId || undefined }),
    fetchAll((a, b) => supabase.from("members").select("id, member_no").order("id").range(a, b)),
  ]);

  const codes = new Map(members.map((m) => [m.id, t.members.code(m.member_no)]));
  const months = [...new Set(all.map((b) => b.month_date.slice(0, 7)))].sort().reverse();
  // Totals and counts cover the chosen group, month and search, whatever status is listed.
  const found = all.filter(
    (b) =>
      (!month || b.month_date.startsWith(month)) &&
      (!search || `${b.member_name} ${b.payer_name} ${codes.get(b.member_id)} ${codes.get(b.payer_id)}`.toLowerCase().includes(search)),
  );
  const inStatus = (wanted: string) =>
    found.filter((b) =>
      wanted === "all" ? true : wanted === "unpaid" ? b.status !== "paid" : b.status === wanted,
    );
  const bills = inStatus(status);
  const chips = [
    { key: "unpaid", label: t.collect.unpaid },
    { key: "paid", label: t.money.status.paid },
    { key: "part_paid", label: t.money.status.part_paid },
    { key: "pending", label: t.money.status.pending },
    { key: "all", label: t.collect.all },
  ];
  const chipQuery = (wanted: string) => ({ group: groupId, month, q: search, mode, status: wanted });
  const today = todayIST();

  return (
    <>
      <h1 className="text-2xl font-bold">{t.collect.title}</h1>
      {/* The key makes the fields follow the address when a button changes it. */}
      <form key={`${groupId}-${month}-${mode}-${search}`} className="grid gap-2 panel">
        <input type="hidden" name="status" value={status} />
        <Input name="q" type="search" defaultValue={search} placeholder={t.members.searchHint} aria-label={t.common.search} />
        <div className="grid grid-cols-2 gap-2">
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
          <Field label={t.collect.month}>
            <NativeSelect name="month" defaultValue={month}>
              <option value="">{t.collect.allMonths}</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatMonth(`${m}-01`)}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <Field label={t.collect.oneTapMode}>
          <NativeSelect name="mode" defaultValue={mode}>
            {PAYMENT_MODES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit" variant="outline">
          {t.collect.show}
        </Button>
      </form>

      <nav aria-label={t.collect.status} className="flex flex-wrap gap-2" data-testid="status-chips">
        {chips.map((chip) => (
          <Link
            key={chip.key}
            href={{ pathname: "/collect", query: chipQuery(chip.key) }}
            aria-current={chip.key === status ? "true" : undefined}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${
              chip.key === status ? "border-primary bg-primary text-primary-foreground" : "bg-card"
            }`}
          >
            {chip.label} {inStatus(chip.key).length}
          </Link>
        ))}
      </nav>

      <p data-testid="collect-totals">
        {t.money.collected}: <strong>{formatINR(sum(found, (b) => b.paid_paise))}</strong>, {t.money.pending}:{" "}
        <strong>{formatINR(sum(found, (b) => b.balance_paise))}</strong>
      </p>
      {bills.length === 0 && <Empty icon={PartyPopper}>{t.collect.none}</Empty>}

      <ul className="grid gap-3">
        {bills.slice(0, SHOWN).map((bill) => (
          <li key={bill.id} className="grid gap-2 panel" data-testid="bill">
            <div className="flex items-start gap-3">
              <Avatar name={bill.member_name} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{bill.member_name}</p>
                <p className="text-xs text-muted-foreground">{billLabel(bill)}</p>
                <p className="text-sm text-muted-foreground">
                  {bill.group_name}, {formatMonth(bill.month_date)}
                  {bill.payer_id !== bill.member_id && `, ${t.collect.via(bill.payer_name)}`}
                </p>
              </div>
              <StatusBadge status={bill.status} />
            </div>
            <p>
              {t.money.paid} {formatINR(bill.paid_paise)}, {t.money.pending}{" "}
              <strong>{formatINR(bill.balance_paise)}</strong>
            </p>
            {bill.balance_paise > 0 && (
              <>
                <ActionForm
                  key={`full-${bill.paid_paise}`}
                  action={recordReceipt}
                  submit={t.collect.markPaid(formatINR(bill.balance_paise), t.money.modes[mode])}
                >
                  <input type="hidden" name="requestId" value={randomUUID()} />
                  <input type="hidden" name="paidOn" value={today} />
                  <input type="hidden" name="mode" value={mode} />
                  <input type="hidden" name="reference" value="" />
                  <input type="hidden" name={`bill:${bill.id}`} value={paiseToInput(bill.balance_paise)} />
                </ActionForm>
                <details>
                  <summary className="cursor-pointer py-1 text-sm font-semibold text-primary">{t.collect.part}</summary>
                  <div className="pt-2">
                    <ActionForm key={`part-${bill.paid_paise}`} action={recordReceipt} submit={t.collect.savePart} variant="outline">
                      <input type="hidden" name="requestId" value={randomUUID()} />
                      <input type="hidden" name="paidOn" value={today} />
                      <input type="hidden" name="reference" value="" />
                      <Field label={t.collect.amount}>
                        <Input name={`bill:${bill.id}`} inputMode="decimal" />
                      </Field>
                      <Field label={t.money.mode}>
                        <NativeSelect name="mode" defaultValue={mode}>
                          {PAYMENT_MODES.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </NativeSelect>
                      </Field>
                    </ActionForm>
                  </div>
                </details>
              </>
            )}
            <Link href={`/collect/${bill.payer_id}`} className="text-sm font-semibold text-primary">
              {t.collect.allBills}
            </Link>
          </li>
        ))}
      </ul>
      {bills.length > SHOWN && <p>{t.collect.more(bills.length - SHOWN)}</p>}
    </>
  );
}
