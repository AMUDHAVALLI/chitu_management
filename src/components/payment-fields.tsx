import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { t } from "@/lib/i18n/en";

export const PAYMENT_MODES = Object.entries(t.money.modes);

export function PaymentFields({ today }: { today: string }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t.money.date}>
          <Input name="paidOn" type="date" defaultValue={today} max={today} />
        </Field>
        <Field label={t.money.mode}>
          <NativeSelect name="mode" defaultValue="cash">
            {PAYMENT_MODES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label={`${t.money.reference} (${t.common.optional})`}>
        <Input name="reference" />
      </Field>
    </>
  );
}
