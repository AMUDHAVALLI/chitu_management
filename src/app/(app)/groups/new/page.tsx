import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { requireOwner } from "@/lib/auth";
import { t } from "@/lib/i18n/en";
import { createGroup } from "../actions";
import { RoundingSelect } from "../rounding-select";

export default async function NewGroupPage() {
  await requireOwner();
  return (
    <>
      <h1 className="text-2xl font-bold">{t.groups.new}</h1>
      <ActionForm action={createGroup} submit={t.groups.create}>
        <Field label={t.groups.name}>
          <Input name="name" required />
        </Field>
        <Field label={t.groups.chitValue}>
          <Input name="chitValue" inputMode="decimal" required />
        </Field>
        <Field label={t.groups.seatCount}>
          <Input name="seatCount" inputMode="numeric" required />
        </Field>
        <Field label={t.groups.startMonth}>
          <Input name="startMonth" type="month" required />
        </Field>
        <Field label={t.groups.dueDay}>
          <Input name="dueDay" inputMode="numeric" required />
        </Field>
        <Field label={t.groups.rounding}>
          <RoundingSelect />
        </Field>
        <Field label={t.groups.commission}>
          <Input name="commission" inputMode="decimal" defaultValue="3" required />
        </Field>
        <Field label={`${t.groups.companyMonth} (${t.common.optional})`}>
          <Input name="companyMonth" inputMode="numeric" defaultValue="2" />
        </Field>
      </ActionForm>
    </>
  );
}
