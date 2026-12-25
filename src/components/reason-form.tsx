import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";

/** A folded-away action that needs a reason before it runs. */
export function ReasonForm({
  title,
  action,
}: {
  title: string;
  action: (state: FormState, form: FormData) => Promise<FormState>;
}) {
  return (
    <details>
      <summary className="cursor-pointer py-1 text-sm font-medium underline">{title}</summary>
      <div className="pt-2">
        <ActionForm action={action} submit={title} variant="destructive">
          <Field label={t.money.reason}>
            <Input name="reason" required />
          </Field>
        </ActionForm>
      </div>
    </details>
  );
}
