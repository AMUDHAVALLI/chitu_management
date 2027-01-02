import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/logo";
import { t } from "@/lib/i18n/en";
import { signIn } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { blocked } = await searchParams;
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-4">
      <div className="hero grid justify-items-center gap-3 py-8 text-center">
        <Logo className="size-36 ring-4 ring-gold/50" />
        <h1 className="text-2xl font-bold">
          {t.appName}: {t.login.title}
        </h1>
        <p className="text-sm text-gold-light">{t.login.tagline}</p>
      </div>
      <div className="panel grid gap-4">
      {blocked && <p className="text-destructive">{t.login.blocked}</p>}
      <ActionForm action={signIn} submit={t.login.submit}>
        <Field label={t.login.email}>
          <Input name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label={t.login.password}>
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
      </ActionForm>
      </div>
    </main>
  );
}
