import { NativeSelect } from "@/components/ui/native-select";
import type { Rounding } from "@/lib/calc/chit";
import { t } from "@/lib/i18n/en";

export function RoundingSelect({ value = "keep_paise", id }: { value?: Rounding; id?: string }) {
  return (
    <NativeSelect id={id} name="rounding" defaultValue={value}>
      {Object.entries(t.groups.roundingModes).map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </NativeSelect>
  );
}
