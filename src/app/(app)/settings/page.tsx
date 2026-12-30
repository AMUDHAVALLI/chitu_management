import { DatabaseBackup, FileSpreadsheet, History, MessageCircle, UserPlus } from "lucide-react";
import { SectionTitle } from "@/components/section-title";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requireOwner } from "@/lib/auth";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { addCollector, setCollectorPassword, setUserActive } from "./actions";
import { saveMessageSettings } from "./message-actions";

export default async function SettingsPage() {
  await requireOwner();
  const supabase = await createClient();
  const settings = await supabase.from("settings").select("*").single();
  if (settings.error) throw new Error(settings.error.message);
  const { data: users, error } = await supabase
    .from("profiles")
    .select("id, name, role, active")
    .order("name");
  if (error) throw new Error(error.message);

  return (
    <>
      <h1 className="text-2xl font-bold">{t.nav.users}</h1>
      <div className="grid grid-cols-2 gap-3">
        {[
          { href: "/settings/import" as const, label: t.import.title, icon: FileSpreadsheet },
          { href: "/settings/log" as const, label: t.log.title, icon: History },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="panel grid justify-items-center gap-2 text-center text-sm font-semibold">
            <span className="rounded-full bg-secondary p-3 text-primary">
              <Icon aria-hidden="true" className="size-6" />
            </span>
            {label}
          </Link>
        ))}
      </div>

      <section className="grid gap-2 panel">
        <SectionTitle icon={MessageCircle}>{t.settingsForm.title}</SectionTitle>
        <ActionForm action={saveMessageSettings} submit={t.common.save}>
          <Field label={t.settingsForm.upiId}>
            <Input name="upiId" defaultValue={settings.data.upi_id} autoCapitalize="none" />
          </Field>
          <Field label={t.settingsForm.payee}>
            <Input name="payeeName" defaultValue={settings.data.upi_payee_name} />
          </Field>
          <Field label={t.settingsForm.template}>
            <Textarea name="template" rows={6} defaultValue={settings.data.whatsapp_template} />
          </Field>
          <p className="text-sm text-muted-foreground">{t.settingsForm.help}</p>
        </ActionForm>
      </section>

      <ul className="grid gap-2">
        {users.map((user) => (
          <li key={user.id} className="grid gap-2 panel">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">
                {user.name} ({t.users[user.role]})
              </span>
              <Badge variant={user.active ? "secondary" : "destructive"}>
                {user.active ? t.users.active : t.users.inactive}
              </Badge>
            </div>
            {user.role === "collector" && (
              <details>
                <summary className="cursor-pointer py-1 text-sm underline">{t.account.setFor}</summary>
                <div className="pt-2">
                  <ActionForm action={setCollectorPassword.bind(null, user.id)} submit={t.account.setFor}>
                    <Field label={t.account.new}>
                      <Input name="password" type="password" autoComplete="new-password" required />
                    </Field>
                  </ActionForm>
                </div>
              </details>
            )}
            {user.role === "collector" && (
              <ActionForm
                action={setUserActive.bind(null, user.id, !user.active)}
                submit={user.active ? t.users.block : t.users.unblock}
                variant="outline"
              />
            )}
          </li>
        ))}
      </ul>

      <section className="grid gap-2 panel">
        <SectionTitle icon={DatabaseBackup}>{t.backup.title}</SectionTitle>
        <p className="text-sm">{t.backup.warning}</p>
        <a href="/api/backup" download className={cn(buttonVariants())}>
          {t.backup.download}
        </a>
      </section>

      <section className="grid gap-2 panel">
        <SectionTitle icon={UserPlus}>{t.users.addCollector}</SectionTitle>
        <ActionForm action={addCollector} submit={t.users.addCollector}>
          <Field label={t.members.name}>
            <Input name="name" required />
          </Field>
          <Field label={`${t.members.phone} (${t.common.optional})`}>
            <Input name="phone" type="tel" inputMode="numeric" />
          </Field>
          <Field label={t.login.email}>
            <Input name="email" type="email" autoComplete="off" required />
          </Field>
          <Field label={t.users.tempPassword}>
            <Input name="password" type="password" autoComplete="new-password" required />
          </Field>
        </ActionForm>
      </section>
    </>
  );
}
