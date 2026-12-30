import { HandCoins } from "lucide-react";
import { Hero } from "@/components/hero";
import { SectionTitle } from "@/components/section-title";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ReceiptList } from "@/components/receipt-list";
import { requireUser } from "@/lib/auth";
import { fetchBills, fetchReceipts, sum } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { formatMonth, todayIST } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { billLabel } from "@/lib/seat-label";
import { createClient } from "@/lib/supabase/server";
import { cancelReceipt } from "../../money-actions";
import { SplitForm } from "./split-form";

export default async function MemberCollectPage({ params }: PageProps<"/collect/[memberId]">) {
  const user = await requireUser();
  const { memberId } = await params;
  const supabase = await createClient();

  const { data: member } = await supabase.from("members").select("id, member_no, name").eq("id", memberId).maybeSingle();
  if (!member) notFound();

  const bills = await fetchBills(supabase, { partyId: member.id });
  const open = bills.filter((b) => b.balance_paise > 0);
  const history = await fetchReceipts(supabase, bills.map((b) => b.id));

  return (
    <>
      <Hero title={member.name} eyebrow={`${t.members.id} ${t.members.code(member.member_no)}`}>
        <p data-testid="member-balance">
          <span className="block text-sm opacity-80">{t.money.pending}:</span>{" "}
          <strong className="text-4xl tabular-nums">{formatINR(sum(open, (b) => b.balance_paise))}</strong>
        </p>
      </Hero>

      {open.length > 0 && (
        <section className="grid gap-2 panel">
          <h2 className="text-lg font-semibold">{t.collect.open}</h2>
          <SplitForm
            // A new form after each payment, so old amounts are never sent twice.
            key={sum(bills, (b) => b.paid_paise)}
            requestId={randomUUID()}
            today={todayIST()}
            bills={open.map((b) => ({
              id: b.id,
              label: `${b.group_name}, ${billLabel(b)}, ${formatMonth(b.month_date)}`,
              balancePaise: b.balance_paise,
            }))}
          />
        </section>
      )}

      <SectionTitle icon={HandCoins}>{t.money.receipts}</SectionTitle>
      {history.length === 0 && <p className="text-muted-foreground">{t.money.noReceipts}</p>}
      <ReceiptList
        rows={history}
        cancel={user.role === "owner" ? { title: t.money.cancelPayment, action: cancelReceipt } : undefined}
      />
    </>
  );
}
