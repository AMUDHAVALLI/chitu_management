import { MessageCircle, PartyPopper } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Empty } from "@/components/empty";
import { ActionForm } from "@/components/action-form";
import { buttonVariants } from "@/components/ui/button";
import { appUrl } from "@/lib/app-url";
import { requireOwner } from "@/lib/auth";
import { fetchBills } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { billLabel } from "@/lib/seat-label";
import { dueLines, fillTemplate, whatsappLink } from "@/lib/messages";
import { pendingByPayer } from "@/lib/reports";
import { gatewayConfig } from "@/lib/sms/gateway";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { createLinks, resetLink, sendSmsNow } from "./actions";

export default async function RemindersPage() {
  await requireOwner();
  const supabase = await createClient();
  const [bills, members, links, settings, base] = await Promise.all([
    fetchBills(supabase),
    fetchAll((a, b) => supabase.from("members").select("id, phone").order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("member_bill_links").select("member_id, token").order("member_id").range(a, b)),
    supabase.from("settings").select("whatsapp_template").single(),
    appUrl(),
  ]);
  if (settings.error) throw new Error(settings.error.message);

  const sms = gatewayConfig() !== null;

  // One message per person who pays, covering every seat in every group.
  const payers = pendingByPayer(bills);
  const phones = new Map(members.map((m) => [m.id, m.phone]));
  const tokens = new Map(links.map((l) => [l.member_id, l.token]));
  const missing = payers.filter((p) => !tokens.has(p.id)).map((p) => p.id);

  return (
    <>
      <h1 className="text-2xl font-bold">{t.reminders.title}</h1>
      <p>{t.reminders.note}</p>
      <Link href="/reminders/sms" className="py-1 underline">
        {t.sms.link}
      </Link>
      {payers.length === 0 && <Empty icon={PartyPopper}>{t.pending.none}</Empty>}
      {missing.length > 0 && (
        <ActionForm action={createLinks.bind(null, missing)} submit={t.reminders.prepare(missing.length)} />
      )}

      <ul className="grid gap-3">
        {payers.map((payer) => {
          const token = tokens.get(payer.id);
          const phone = phones.get(payer.id);
          const link = token ? `${base}/bill/${token}` : "";
          const message = fillTemplate(settings.data.whatsapp_template, {
            name: payer.name,
            total: formatINR(payer.totalPaise),
            details: dueLines(payer.bills, payer.id, billLabel),
            link,
          });
          return (
            <li key={payer.id} className="grid gap-2 panel" data-testid="reminder">
              <p className="flex items-center gap-3 font-semibold">
                <Avatar name={payer.name} />
                <span className="min-w-0 flex-1 truncate">{payer.name}</span>
                <span className="text-lg tabular-nums">{formatINR(payer.totalPaise)}</span>
              </p>
              {sms && phone && (
                <ActionForm
                  action={sendSmsNow.bind(null, payer.id)}
                  submit={t.sms.sendNow}
                  done={t.sms.sendingNow}
                />
              )}
              {token && (
                <>
                  <details>
                    <summary className="cursor-pointer py-1 text-sm underline">{t.reminders.seeMessage}</summary>
                    <p className="text-sm break-words whitespace-pre-wrap" data-testid="message">
                      {message}
                    </p>
                  </details>
                  {phone ? (
                    <a
                      href={whatsappLink(phone, message)}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(buttonVariants(), "bg-green-700 hover:bg-green-800")}
                    >
                      <MessageCircle aria-hidden="true" className="size-5" />
                      {t.reminders.send}
                    </a>
                  ) : (
                    <p className="text-sm text-destructive">{t.reminders.noPhone}</p>
                  )}
                  <a href={link} target="_blank" rel="noreferrer" className="text-sm underline">
                    {t.reminders.openPage}
                  </a>
                  <details>
                    <summary className="cursor-pointer py-1 text-sm underline">{t.reminders.newLink}</summary>
                    <p className="py-1 text-sm">{t.reminders.newLinkWarning}</p>
                    <ActionForm
                      action={resetLink.bind(null, payer.id)}
                      submit={t.reminders.newLink}
                      variant="destructive"
                    />
                  </details>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
