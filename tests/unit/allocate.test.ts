import { describe, expect, it } from "vitest";
import { allocateInOrder } from "@/lib/calc/allocate";

const bills = [
  { id: "a", balancePaise: 100 },
  { id: "b", balancePaise: 250 },
  { id: "c", balancePaise: 50 },
];
const amounts = (total: number) => allocateInOrder(bills, total).allocations.map((a) => a.amountPaise);

describe("splitting one payment", () => {
  it("clears the oldest bills first", () => {
    expect(amounts(220)).toEqual([100, 120, 0]);
    expect(amounts(400)).toEqual([100, 250, 50]);
    expect(amounts(0)).toEqual([0, 0, 0]);
  });

  it("reports money that has nowhere to go", () => {
    expect(allocateInOrder(bills, 401).leftoverPaise).toBe(1);
  });
});
