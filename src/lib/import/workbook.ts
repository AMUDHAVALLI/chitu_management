import type ExcelJS from "exceljs";

export type CellValue = string | number | Date | null;

export type SheetGrid = {
  name: string;
  /** rows[0] is Excel row 1; rows[r][0] is column A. Hidden and filtered rows are included. */
  rows: CellValue[][];
  hiddenRows: number[];
};

function plain(value: ExcelJS.CellValue): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" || value instanceof Date) return value;
  if (typeof value === "string") return value.trim() === "" ? null : value.trim();
  if (typeof value === "boolean") return String(value);
  if ("richText" in value) return plain(value.richText.map((part) => part.text).join(""));
  if ("error" in value) return value.error;
  if ("result" in value) return plain(value.result as ExcelJS.CellValue);
  if ("formula" in value || "sharedFormula" in value) return "#FORMULA_WITHOUT_VALUE";
  if ("text" in value) return plain(value.text as ExcelJS.CellValue);
  return null;
}

export function toGrids(workbook: ExcelJS.Workbook): SheetGrid[] {
  return workbook.worksheets.map((sheet) => {
    const rows: CellValue[][] = [];
    const hiddenRows: number[] = [];
    for (let r = 1; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      if (row.hidden) hiddenRows.push(r);
      const cells: CellValue[] = [];
      for (let c = 1; c <= sheet.columnCount; c++) cells.push(plain(row.getCell(c).value));
      rows.push(cells);
    }
    return { name: sheet.name, rows, hiddenRows };
  });
}
