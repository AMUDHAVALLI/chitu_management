import { describe, expect, it } from "vitest";
import { analyse, guessSettings, noEdits, readMonth, type Edits } from "@/lib/import/analyse";
import { toGrids } from "@/lib/import/workbook";
import { sampleWorkbook } from "../fixtures/sample-workbook";

const grid = toGrids(sampleWorkbook())[0];
const settings = { ...guessSettings(grid), chitValue: "50,000", dueDay: "10" };
const run = (edits: Partial<Edits> = {}, over = {}, members: { id: string; name: string }[] = []) =>
  analyse(grid, { ...settings, ...over }, { ...noEdits(), ...edits }, members);
const ids = (result: ReturnType<typeof run>) => result.issues.map((i) => i.id);

describe("reading a group sheet", () => {
  it("finds the name column and the first month", () => {
    expect(settings).toMatchObject({ nameColumn: 0, startMonth: "2026-01", groupName: "50K A" });
    expect(readMonth("Jan-25")).toBe("2025-01");
    expect(readMonth("September 2024")).toBe("2024-09");
    expect(readMonth("Winner")).toBeNull();
  });

  it("reads hidden rows and leaves the total row out, visibly", () => {
    const result = run();
    expect(result.seats.map((s) => s.name)).toEqual(["Asha Sample", "Asha Sample", "Bala Sample", "Owner Sample"]);
    expect(result.seats[2].hidden).toBe(true);
    expect(result.leftOut).toEqual([{ row: 11, name: "Total" }]);
    expect(result.names).toMatchObject([{ name: "Asha Sample", seats: 2 }, { seats: 1 }, { seats: 1 }]);
  });

  it("asks about an unknown winner and a due that breaks the formula, and will not save until answered", () => {
    const result = run();
    expect(ids(result)).toEqual(["winner:3", "due:6:3"]);
    expect(result.payload).toBeNull();
    expect(run({ winners: { 3: 9 } }).payload).toBeNull(); // the due is still undecided
  });

  it("keeps the old due once the owner accepts it", () => {
    const result = run({ winners: { 3: 9 }, kept: { "due:6:3": true } });
    expect(result.payload).not.toBeNull();
    expect(result.payload!.months).toMatchObject([
      { month_number: 1, winner_seat: 1, due_paise: 1050000, payout_paid: true, payments: [1050000, 1050000, 1050000, 1050000] },
      { month_number: 2, winner_seat: 4, auction_paise: 0, due_paise: 1250000, payout_paid: true, payments: [1250000, 1250000, 0, 1250000] },
      { month_number: 3, winner_seat: 3, due_paise: 1060000, payout_paid: false, payments: [1060000, 400000, 0, 0] },
    ]);
    expect(result.payload!.expected_billed_paise).toBe(4 * (1050000 + 1250000 + 1060000));
    expect(result.payload!.expected_paid_paise).toBe(4200000 + 3750000 + 1460000);
  });

  it("uses a correction the owner types, and nothing else", () => {
    const result = run({ winners: { 3: 9 }, cells: { "6:3": "10500", "7:3": "10500" } });
    expect(result.issues).toEqual([]);
    expect(result.payload!.months[2]).toMatchObject({ due_paise: 1050000, payments: [1050000, 400000, 0, 0] });
  });

  it("blocks overpayment, text in an amount cell and a seat winning twice", () => {
    expect(ids(run({ cells: { "7:1": "10501" } }))).toContain("overpaid:7:1");
    expect(ids(run({ cells: { "7:1": "gpay" } }))).toContain("nan:7:1");
    expect(ids(run({ winners: { 2: 10, 3: 10 } }))).toContain("winner:3");
    expect(run({ cells: { "7:1": "10501" }, kept: { "overpaid:7:1": true } }).payload).toBeNull();
  });

  it("flags an auction amount equal to the chit value", () => {
    const issue = run({ cells: { "3:1": "50000" } }).issues.find((i) => i.id === "placeholder:3:1");
    expect(issue).toMatchObject({ severity: "check" });
    expect(ids(run({ cells: { "3:1": "50001" } }))).toContain("over:3:1");
  });

  it("matches an existing member by name, and asks when two share it", () => {
    expect(run({}, {}, [{ id: "m1", name: "bala  sample" }]).names[1].memberId).toBe("m1");
    const two = [{ id: "m1", name: "Bala Sample" }, { id: "m2", name: "Bala Sample" }];
    expect(ids(run({}, {}, two))).toContain("member:bala sample");
  });
});
