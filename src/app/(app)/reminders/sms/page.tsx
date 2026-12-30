import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { requireOwner } from "@/lib/auth";
import { formatINR } from "@/lib/calc/money";
import { formatDateTime } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { missingSettings } from "@/lib/sms/gateway";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { checkStatuses, setSms, testSms } from "./actions";

export default async function SmsPage() {
  await requireOwner();
  const supabase = await createClient();
  const [settings, log] = await Promise.all([
    supabase.from("settings").select("sms_enabled").single(),
    supabase
      .from("sms_reminders")
      .select("id, slot, amount_paise, status, error, created_at, members(name)")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (settings.error) throw new Error(settings.error.message);
  if (log.error) throw new Error(log.error.message);
  const on = settings.data.sms_enabled;
  const missing = missingSettings();
  const ready = missing.length === 0;

  return (
    <>
      <h1 className="text-2xl font-bold">{t.sms.title}</h1>
      <p>{t.sms.note}</p>

      <section className="grid gap-3 panel">
        <p className="font-semibold" data-testid="sms-state">
          {on ? t.sms.on : t.sms.off}
        </p>
        {!ready && (
          <div className="grid gap-1 text-sm text-destructive">
            <p>{t.sms.notSetUp}</p>
            <p>{t.sms.missing}</p>
            <ul className="break-all font-mono" data-testid="sms-missing">
              {missing.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        )}
        {/* Turning it on would do nothing until the phone is connected. */}
        {(ready || on) && (
          <ActionForm
            key={String(on)}
            action={setSms.bind(null, !on)}
            submit={on ? t.sms.turnOff : t.sms.turnOn}
            variant={on ? "outline" : "default"}
          />
        )}
      </section>

      {ready && (
        <section className="grid gap-3 panel">
          <h2 className="font-semibold">{t.sms.testTitle}</h2>
          <p className="text-sm">{t.sms.testNote}</p>
          <ActionForm action={testSms} submit={t.sms.testSend} variant="outline">
            <Field label={t.sms.mobile}>
              <Input name="mobile" inputMode="numeric" maxLength={10} required />
            </Field>
          </ActionForm>
        </section>
      )}

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">{t.sms.sentList}</h2>
        {log.data.length === 0 && <p>{t.sms.nothingYet}</p>}
        {ready && log.data.length > 0 && (
          <ActionForm action={checkStatuses} submit={t.sms.check} variant="outline" />
        )}
        <ul className="grid gap-2">
          {log.data.map((row) => (
            <li key={row.id} className="grid gap-1 panel text-sm" data-testid="sms-row">
              <p className="flex justify-between gap-3 font-semibold">
                <span className="min-w-0 truncate">{row.members?.name}</span>
                <span className="tabular-nums">{formatINR(row.amount_paise)}</span>
              </p>
              <p className="flex justify-between gap-3">
                <span>{formatDateTime(row.created_at)}</span>
                <span className={cn("font-medium", row.status === "failed" && "text-destructive")}>
                  {t.sms.status[row.status as keyof typeof t.sms.status]}
                </span>
              </p>
              {row.error && <p className="break-words text-destructive">{row.error}</p>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
