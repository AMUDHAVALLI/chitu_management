import { Badge } from "@/components/ui/badge";
import type { BillStatus } from "@/lib/bills";
import { t } from "@/lib/i18n/en";

const colour: Record<BillStatus, string> = {
  pending: "bg-red-100 text-red-800",
  part_paid: "bg-amber-100 text-amber-900",
  paid: "bg-green-100 text-green-800",
};

export function StatusBadge({ status }: { status: BillStatus }) {
  return <Badge className={colour[status]}>{t.money.status[status]}</Badge>;
}
