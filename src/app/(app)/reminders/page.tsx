import { ActionForm } from "@/components/action-form";
import { buttonVariants } from "@/components/ui/button";
import { appUrl } from "@/lib/app-url";
import { requireOwner } from "@/lib/auth";
import { fetchBills } from "@/lib/bills";
import { formatINR } from "@/lib/calc/money";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { dueLines, fillTemplate, whatsappLink } from "@/lib/messages";
import { pendingByPayer } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { createLinks, resetLink } from "./actions";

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

  // One message per person who pays, covering every seat in every group.
  const payers = pendingByPayer(bills);
  const phones = new Map(members.map((m) => [m.id, m.phone]));
  const tokens = new Map(links.map((l) => [l.member_id, l.token]));
  const missing = payers.filter((p) => !tokens.has(p.id)).map((p) => p.id);

  return (
    <>
      <h1 className="text-2xl font-bold">{t.reminders.title}</h1>
      <p>{t.reminders.note}</p>
      {payers.length === 0 && <p className="text-muted-foreground">{t.pending.none}</p>}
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
            details: dueLines(payer.bills, payer.id, t.seats.seat),
            link,
          });
          return (
            <li key={payer.id} className="grid gap-2 rounded-lg border p-3" data-testid="reminder">
              <p className="flex justify-between gap-2 font-semibold">
                <span>{payer.name}</span>
                <span>{formatINR(payer.totalPaise)}</span>
              </p>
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
                      className={cn(buttonVariants())}
                    >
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
