import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/en";
import { changePassword } from "./actions";

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <>
      <h1 className="text-2xl font-bold">{user.name}</h1>
      <h2 className="text-lg font-semibold">{t.account.change}</h2>
      <ActionForm action={changePassword} submit={t.account.change}>
        <Field label={t.account.current}>
          <Input name="current" type="password" autoComplete="current-password" required />
        </Field>
        <Field label={t.account.new}>
          <Input name="password" type="password" autoComplete="new-password" required />
        </Field>
      </ActionForm>
    </>
  );
}
