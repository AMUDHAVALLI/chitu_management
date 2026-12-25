/** An invented workbook in the old layout, with the kinds of fault real sheets have. */
import ExcelJS from "exceljs";

/**
 * ₹50,000, 4 seats, company month 2. Three months held.
 * Faults: month 3 due is ₹10,600 (formula ₹10,500); winner spelt differently;
 * a hidden seat row; a total row.
 */
/** `tag` keeps names unique when a test shares its database with other runs. */
export function sampleWorkbook(sheetName = "50K A", tag = "") {
  const name = (first: string) => `${first} Sample${tag}`;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRows([
    ["Month", new Date(Date.UTC(2026, 0, 1)), new Date(Date.UTC(2026, 1, 1)), new Date(Date.UTC(2026, 2, 1)), new Date(Date.UTC(2026, 3, 1))],
    ["No", 1, 2, 3, 4],
    ["Winner", name("Asha"), name("Owner"), "Bala S.", null],
    ["Auction", 9500, null, 9500, null],
    ["Paid to", "Asha", "Owner", null, null],
    ["Kasir", 2000, 0, 2000, null],
    ["Due", 10500, 12500, 10600, null],
    [name("Asha"), 10500, 12500, 10600, null],
    [name("Asha"), 10500, 12500, 4000, null],
    [name("Bala"), 10500, null, null, null],
    [name("Owner"), 10500, 12500, null, null],
    ["Total", 42000, 37500, 14600, null],
  ]);
  sheet.getRow(10).hidden = true;
  return workbook;
}

export const otherSheet = (workbook: ExcelJS.Workbook) => workbook.addWorksheet("Notes").addRow(["not a group"]);
