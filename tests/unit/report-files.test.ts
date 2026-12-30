import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { commissionReport, memberReport, pendingReport, type StatementBill } from "@/lib/reports-out/model";
import { toPdf } from "@/lib/reports-out/pdf";
import { toXlsx } from "@/lib/reports-out/xlsx";

const bill = (over: Partial<StatementBill>): StatementBill => ({
  id: "1", group_id: "g", group_name: "2 lakh", month_id: "m", month_number: 1, month_date: "2026-01-01",
  due_date: "2026-01-10", seat_id: "s", seat_number: 1, member_no: 1, member_seat: null, member_id: "a", member_name: "Asha", payer_id: "a",
  payer_name: "Asha", amount_paise: 750000, paid_paise: 0, balance_paise: 750000, status: "pending", ...over,
});
const bills = [
  bill({ paid_paise: 500000, balance_paise: 250000, status: "part_paid" }),
  bill({ id: "2", seat_number: 2, member_id: "b", member_name: "பாலா", amount_paise: 18150050, balance_paise: 18150050 }),
];

async function sheetRows(file: Buffer, index = 0) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(file as unknown as ArrayBuffer);
  const rows: ExcelJS.CellValue[][] = [];
  workbook.worksheets[index].eachRow((row) => rows.push((row.values as ExcelJS.CellValue[]).slice(1)));
  return rows;
}

describe("pending list report", () => {
  const report = pendingReport(bills, new Map([["a", "9000000000"]]), "2026-02-01");

  it("totals what is pending", () => {
    expect(report.summary[0].value).toBe(18400050);
    expect(report.sections[0].total!.slice(-3)).toEqual([18900050, 500000, 18400050]);
  });

  it("writes rupees as numbers in Excel", async () => {
    const rows = await sheetRows(await toXlsx(report));
    expect(rows.at(-1)!.slice(-3)).toEqual([189000.5, 5000, 184000.5]);
    expect(rows.some((r) => r.includes("பாலா"))).toBe(true);
  });

  it("makes a PDF, including Tamil names", async () => {
    const file = await toPdf(report);
    expect(file.subarray(0, 5).toString()).toBe("%PDF-");
    expect(file.length).toBeGreaterThan(5000);
  }, 60_000);
});

describe("member statement", () => {
  const report = memberReport(
    { id: "a", member_no: 1, name: "Asha" },
    bills,
    [{ paid_on: "2026-01-05", mode: "imported", reference: null, bill_id: "1", amount_paise: 500000 }],
    [{ group_name: "2 lakh", seat: "M001", month_date: "2026-01-01", payout_paise: 18150000 }],
    "2026-02-01",
  );

  it("keeps own balance apart from seats paid for others", () => {
    expect(report.summary.map((s) => s.value)).toEqual([250000, 18150050]);
    expect(report.sections[1].total!.at(-1)).toBe(500000);
  });

  it("puts each section on its own sheet", async () => {
    expect((await sheetRows(await toXlsx(report), 2)).at(-1)).toContain(181500);
  });
});

describe("commission report", () => {
  const month = { group_id: "g", month_number: 1, commission_bps: 300, commission_paise: 600000 };
  const months = [
    { ...month, month_date: "2026-01-01" },
    { ...month, month_number: 2, month_date: "2026-02-01", commission_bps: 0, commission_paise: 0 },
    { ...month, month_number: 3, month_date: "2026-03-01" },
  ];

  it("counts only the chosen months", () => {
    const groups = [{ id: "g", name: "2 lakh" }];
    expect(commissionReport(groups, months, "", "").summary[0].value).toBe(1200000);
    expect(commissionReport(groups, months, "2026-02", "2026-03").summary[0].value).toBe(600000);
  });
});
