import type { MonthFigures } from "@/lib/calc/chit";
import { formatINR } from "@/lib/calc/money";
import { t } from "@/lib/i18n/en";

export function Figures({ figures }: { figures: Omit<MonthFigures, "fullInstalmentPaise"> }) {
  return (
    <dl className="grid grid-cols-2 gap-1" data-testid="preview">
      <dt>{t.preview.payout}</dt>
      <dd className="text-right font-semibold">{formatINR(figures.payoutPaise)}</dd>
      <dt>{t.preview.commission}</dt>
      <dd className="text-right">{formatINR(figures.commissionPaise)}</dd>
      <dt>{t.preview.due}</dt>
      <dd className="text-right font-semibold">{formatINR(figures.duePaise)}</dd>
      <dt>{t.preview.kasir}</dt>
      <dd className="text-right">{formatINR(figures.kasirPaise)}</dd>
      {figures.roundingDiffPaise !== 0 && (
        <>
          <dt className="text-amber-700">{t.preview.difference}</dt>
          <dd className="text-right text-amber-700">{formatINR(figures.roundingDiffPaise)}</dd>
        </>
      )}
    </dl>
  );
}
