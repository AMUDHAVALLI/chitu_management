import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n/en";
import { signIn } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { blocked } = await searchParams;
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-4">
      <div className="grid justify-items-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="flex size-20 items-center justify-center rounded-3xl bg-linear-to-br from-teal-600 to-teal-900 text-4xl font-bold text-white shadow-lg"
        >
          ₹
        </span>
        <h1 className="text-2xl font-bold">
          {t.appName}: {t.login.title}
        </h1>
        <p className="text-muted-foreground">{t.login.tagline}</p>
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
