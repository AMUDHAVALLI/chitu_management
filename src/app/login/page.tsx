import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n/en";
import { signIn } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { blocked } = await searchParams;
  return (
    <main className="mx-auto grid max-w-sm gap-4 p-4 pt-16">
      <h1 className="text-2xl font-bold">
        {t.appName}: {t.login.title}
      </h1>
      {blocked && <p className="text-destructive">{t.login.blocked}</p>}
      <ActionForm action={signIn} submit={t.login.submit}>
        <Field label={t.login.email}>
          <Input name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label={t.login.password}>
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
      </ActionForm>
    </main>
  );
}
