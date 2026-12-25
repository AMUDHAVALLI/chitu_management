import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n/en";

type Member = {
  name: string;
  phone: string | null;
  introduced_by: string | null;
  notes: string | null;
};

export function MemberFields({
  member,
  others,
}: {
  member?: Member;
  others: { id: string; name: string }[];
}) {
  return (
    <>
      <Field label={t.members.name}>
        <Input name="name" defaultValue={member?.name} required />
      </Field>
      <Field label={`${t.members.phone} (${t.common.optional})`}>
        <Input name="phone" type="tel" inputMode="numeric" defaultValue={member?.phone ?? ""} />
      </Field>
      <Field label={t.members.introducedBy}>
        <NativeSelect name="introducedBy" defaultValue={member?.introduced_by ?? ""}>
          <option value="">{t.common.none}</option>
          {others.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={`${t.members.notes} (${t.common.optional})`}>
        <Textarea name="notes" defaultValue={member?.notes ?? ""} />
      </Field>
    </>
  );
}
