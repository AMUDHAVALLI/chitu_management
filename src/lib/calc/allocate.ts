import { assertPaise, type Paise } from "./money";

export type OpenBill = { id: string; balancePaise: Paise };

/** Fills bills in the order given (oldest first). Anything left over is returned, never absorbed. */
export function allocateInOrder(bills: OpenBill[], totalPaise: Paise) {
  assertPaise(totalPaise, "total");
  let left = totalPaise;
  const allocations = bills.map((bill) => {
    const amountPaise = Math.max(0, Math.min(left, bill.balancePaise));
    left -= amountPaise;
    return { billId: bill.id, amountPaise };
  });
  return { allocations, leftoverPaise: left };
}
