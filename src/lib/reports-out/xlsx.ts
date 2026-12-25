import ExcelJS from "exceljs";
import type { Cell, ColumnType, Report } from "./model";

// Indian digit grouping: 1,23,45,678.
const MONEY_FORMAT = "[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00";

const toExcel = (value: Cell, type: ColumnType) =>
  type === "money" && typeof value === "number" ? value / 100 : value;

export async function toXlsx(report: Report): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const used = new Set<string>();

  const sheetName = (heading: string) => {
    const base = heading.replace(/[\\/?*:[\]]/g, " ").slice(0, 28);
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base} ${n}`;
    used.add(name);
    return name;
  };

  report.sections.forEach((section, index) => {
    const sheet = workbook.addWorksheet(sheetName(section.heading));
    sheet.columns = section.columns.map((c) => ({ width: c.width }));
    const write = (values: Cell[], types: ColumnType[], bold = false) => {
      const row = sheet.addRow(values.map((v, i) => toExcel(v, types[i])));
      if (bold) row.font = { bold: true };
      types.forEach((type, i) => {
        if (type === "money") row.getCell(i + 1).numFmt = MONEY_FORMAT;
      });
    };
    sheet.addRow([report.title]).font = { bold: true, size: 14 };
    sheet.addRow([report.subtitle]);
    if (index === 0) {
      for (const item of report.summary) write([item.label, item.value], ["text", item.type]);
    }
    sheet.addRow([]);
    const types = section.columns.map((c) => c.type);
    write(section.columns.map((c) => c.label), types.map(() => "text"), true);
    for (const row of section.rows) write(row, types);
    if (section.total) write(section.total, types, true);
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
