"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { PaymentFields } from "@/components/payment-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { allocateInOrder } from "@/lib/calc/allocate";
import { formatINR, paiseToInput, parseRupees } from "@/lib/calc/money";
import { t } from "@/lib/i18n/en";
import { recordReceipt } from "../../money-actions";

type Props = {
  bills: { id: string; label: string; balancePaise: number }[];
  requestId: string;
  today: string;
};

/** One amount spread over several bills, oldest first, editable before saving. */
export function SplitForm({ bills, requestId, today }: Props) {
  const [total, setTotal] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const split = () => {
    const paise = parseRupees(total);
    if (paise === null) return;
    const { allocations } = allocateInOrder(bills, paise);
    setAmounts(
      Object.fromEntries(allocations.map((a) => [a.billId, a.amountPaise ? paiseToInput(a.amountPaise) : ""])),
    );
  };
  const splitPaise = Object.values(amounts).reduce((s, v) => s + (parseRupees(v) ?? 0), 0);

  return (
    <ActionForm action={recordReceipt} submit={t.collect.save}>
      <input type="hidden" name="requestId" value={requestId} />
      <Field label={t.collect.received}>
        <Input name="total" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
      </Field>
      <Button type="button" variant="outline" onClick={split}>
        {t.collect.split}
      </Button>
      {bills.map((bill) => (
        <Field key={bill.id} label={`${bill.label}, ${formatINR(bill.balancePaise)}`}>
          <Input
            name={`bill:${bill.id}`}
            inputMode="decimal"
            value={amounts[bill.id] ?? ""}
            onChange={(e) => setAmounts({ ...amounts, [bill.id]: e.target.value })}
          />
        </Field>
      ))}
      <p data-testid="split-total">
        {t.collect.total}: <strong>{formatINR(splitPaise)}</strong>
      </p>
      <PaymentFields today={today} />
    </ActionForm>
  );
}
