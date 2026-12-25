/**
 * Reads one group sheet: row 1 month, row 2 month number, row 3 winner,
 * row 4 auction amount, row 5 paid to, row 6 kasir, row 7 due, one seat per row
 * from row 8. Nothing is changed silently: every doubt becomes an issue that the
 * owner must correct or explicitly keep before saving.
 */
import { calculateAuction, calculateCompanyMonth, rateForMonth, type Rounding } from "@/lib/calc/chit";
import { formatINR, MAX_PAISE, parsePercent, parseRupees } from "@/lib/calc/money";
import type { CellValue, SheetGrid } from "./workbook";

const ROW = { month: 0, number: 1, winner: 2, auction: 3, paidTo: 4, kasir: 5, due: 6, firstSeat: 7 };

export type SheetSettings = {
  groupName: string;
  chitValue: string;
  commission: string;
  laterRateMonth: string;
  laterRate: string;
  startMonth: string; // "YYYY-MM"
  dueDay: string;
  rounding: Rounding;
  companyMonth: string;
  nameColumn: number; // 0 = column A
  payoutsPaid: boolean; // a filled "paid to" cell means the payout was made
};

export type Edits = {
  /** "row:column" (both from 0) -> what the owner typed instead. */
  cells: Record<string, string>;
  excludedRows: Record<number, boolean>;
  /** month number -> row of the winning seat. */
  winners: Record<number, number>;
  /** name key -> existing member id, or "" for a new member. */
  members: Record<string, string>;
  /** issue ids the owner has chosen to keep as written. */
  kept: Record<string, boolean>;
};

export const noEdits = (): Edits => ({ cells: {}, excludedRows: {}, winners: {}, members: {}, kept: {} });

export type Issue = {
  id: string;
  /** "fix" blocks saving; "check" can be kept as written. */
  severity: "fix" | "check";
  message: string;
  cell?: { row: number; column: number; value: string };
  winnerMonth?: number;
};

export type ImportPayload = {
  name: string;
  chit_value_paise: number;
  seat_count: number;
  start_month: string;
  due_day: number;
  rounding: Rounding;
  company_month_number: number | null;
  rates: { from: number; bps: number }[];
  members: { key: string; member_id: string | null; name: string }[];
  seats: string[];
  months: {
    month_number: number;
    month_date: string;
    auction_paise: number;
    due_paise: number;
    kasir_paise: number;
    winner_seat: number;
    paid_to: string;
    payout_paid: boolean;
    payments: number[];
  }[];
  expected_billed_paise: number;
  expected_paid_paise: number;
};

export type Analysis = {
  issues: Issue[];
  seats: { row: number; name: string; hidden: boolean }[];
  leftOut: { row: number; name: string }[];
  names: { key: string; name: string; seats: number; memberId: string }[];
  months: { number: number; column: number; winnerText: string; winnerRow: number | null }[];
  billedPaise: number;
  paidPaise: number;
  /** Set only when nothing is left to fix or decide. */
  payload: ImportPayload | null;
};

const columnName = (c: number): string =>
  (c >= 26 ? columnName(Math.floor(c / 26) - 1) : "") + String.fromCharCode(65 + (c % 26));
export const cellName = (row: number, column: number) => `${columnName(column)}${row + 1}`;

export const nameKey = (name: string) => name.toLowerCase().replace(/\s+/g, " ").trim();

const text = (value: CellValue) =>
  value === null ? "" : value instanceof Date ? value.toISOString().slice(0, 10) : String(value);

type Amount = { paise: number | null; problem?: "not_a_number" | "too_precise" };

function readAmount(value: CellValue): Amount {
  if (value === null) return { paise: null };
  if (typeof value === "number") {
    const paise = Math.round(value * 100);
    if (value < 0 || paise > MAX_PAISE) return { paise: null, problem: "not_a_number" };
    if (Math.abs(value * 100 - paise) > 1e-6) return { paise, problem: "too_precise" };
    return { paise };
  }
  const paise = typeof value === "string" ? parseRupees(value) : null;
  return paise === null ? { paise: null, problem: "not_a_number" } : { paise };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "YYYY-MM" from a date cell or text such as "Jan-25" or "January 2025". */
export function readMonth(value: CellValue): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 7);
  const match = /^([a-z]{3})[a-z]*[\s\-'/.]*(\d{2}|\d{4})$/i.exec(text(value).trim());
  if (!match) return null;
  const month = MONTHS.indexOf(match[1].toLowerCase()) + 1;
  if (!month) return null;
  const year = match[2].length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
  return `${year}-${String(month).padStart(2, "0")}`;
}

function addMonths(yearMonth: string, count: number): string {
  const date = new Date(`${yearMonth}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

/** Month columns are those with a whole number in row 2. */
function monthColumns(grid: SheetGrid) {
  const found: { column: number; number: number }[] = [];
  (grid.rows[ROW.number] ?? []).forEach((value, column) => {
    const number = typeof value === "number" ? value : /^\d+$/.test(text(value)) ? Number(value) : 0;
    if (Number.isInteger(number) && number >= 1 && number <= 200) found.push({ column, number });
  });
  return found;
}

export function guessSettings(grid: SheetGrid): SheetSettings {
  const columns = monthColumns(grid);
  const limit = columns[0]?.column ?? 1;
  // The name column is the one before the months with the most text.
  let nameColumn = 0;
  let most = -1;
  for (let c = 0; c < Math.max(limit, 1); c++) {
    const count = grid.rows.slice(ROW.firstSeat).filter((row) => typeof row[c] === "string").length;
    if (count > most) [most, nameColumn] = [count, c];
  }
  const first = columns.find((m) => m.number === 1);
  return {
    groupName: grid.name,
    chitValue: "",
    commission: "3",
    laterRateMonth: "",
    laterRate: "",
    startMonth: (first && readMonth(grid.rows[ROW.month]?.[first.column] ?? null)) || "",
    dueDay: "",
    rounding: "keep_paise",
    companyMonth: "2",
    nameColumn,
    payoutsPaid: true,
  };
}

export function analyse(
  grid: SheetGrid,
  settings: SheetSettings,
  edits: Edits,
  existingMembers: { id: string; name: string }[],
): Analysis {
  const issues: Issue[] = [];
  const cell = (row: number, column: number): CellValue => {
    const edited = edits.cells[`${row}:${column}`];
    if (edited !== undefined) return edited.trim() === "" ? null : edited.trim();
    return grid.rows[row]?.[column] ?? null;
  };
  const add = (severity: Issue["severity"], id: string, message: string, extra?: Partial<Issue>) =>
    issues.push({ id, severity, message, ...extra });
  const atCell = (severity: Issue["severity"], row: number, column: number, message: string, kind: string) =>
    add(severity, `${kind}:${row}:${column}`, `${cellName(row, column)}: ${message}`, {
      cell: { row, column, value: text(cell(row, column)) },
    });

  // Settings the sheet does not hold.
  const chit = parseRupees(settings.chitValue);
  const rate = parsePercent(settings.commission);
  const dueDay = Number(settings.dueDay);
  const companyMonth = settings.companyMonth.trim() === "" ? null : Number(settings.companyMonth);
  if (!settings.groupName.trim()) add("fix", "name", "Enter the group name.");
  if (!chit) add("fix", "chit", "Enter the chit value.");
  if (rate === null) add("fix", "rate", "Enter the commission percent.");
  if (!/^\d+$/.test(settings.dueDay) || dueDay < 1 || dueDay > 31) add("fix", "dueDay", "Enter the due day, 1 to 31.");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(settings.startMonth)) add("fix", "start", "Choose the month of month 1.");

  // Seats: one per row from row 8.
  const columns = monthColumns(grid);
  const seats: Analysis["seats"] = [];
  const leftOut: Analysis["leftOut"] = [];
  for (let r = ROW.firstSeat; r < grid.rows.length; r++) {
    const name = text(cell(r, settings.nameColumn)).trim();
    const hasData = columns.some((m) => cell(r, m.column) !== null);
    if (!name && !hasData) continue;
    const excluded = edits.excludedRows[r] ?? /^(grand\s*)?total/i.test(name);
    if (excluded) {
      leftOut.push({ row: r, name });
      continue;
    }
    if (!name) {
      atCell("fix", r, settings.nameColumn, "amounts without a name. Enter the name, or leave this row out.", "noname");
    }
    seats.push({ row: r, name, hidden: grid.hiddenRows.includes(r + 1) });
  }
  const seatCount = seats.length;
  if (seatCount < 2 || seatCount > 200) add("fix", "seats", `A group needs 2 to 200 seats. Found ${seatCount}.`);
  if (companyMonth !== null && !(Number.isInteger(companyMonth) && companyMonth >= 1 && companyMonth <= seatCount)) {
    add("fix", "company", "The company month must be one of the group's months, or empty.");
  }

  const rates = [{ from: 1, bps: rate ?? 0 }];
  if (settings.laterRateMonth.trim() || settings.laterRate.trim()) {
    const from = Number(settings.laterRateMonth);
    const bps = parsePercent(settings.laterRate);
    if (!Number.isInteger(from) || from < 2 || from > seatCount || bps === null) {
      add("fix", "laterRate", "Enter both the month and the new commission percent, or neither.");
    } else rates.push({ from, bps });
  }

  // Members: rows with the same name are one person holding several seats.
  const names: Analysis["names"] = [];
  for (const seat of seats) {
    if (!seat.name) continue;
    const key = nameKey(seat.name);
    const known = names.find((n) => n.key === key);
    if (known) known.seats++;
    else {
      const matches = existingMembers.filter((m) => nameKey(m.name) === key);
      const chosen = edits.members[key] ?? (matches.length === 1 ? matches[0].id : "");
      if (matches.length > 1 && edits.members[key] === undefined) {
        add("fix", `member:${key}`, `Several members are called ${seat.name}. Choose which one under Names.`);
      }
      names.push({ key, name: seat.name, seats: 1, memberId: chosen });
    }
  }

  // Which columns are months that have happened.
  const held: typeof columns = [];
  for (const column of [...columns].sort((a, b) => a.number - b.number)) {
    const started =
      cell(ROW.winner, column.column) !== null ||
      cell(ROW.auction, column.column) !== null ||
      seats.some((s) => cell(s.row, column.column) !== null);
    if (!started) {
      if (cell(ROW.due, column.column) !== null) {
        add(
          "check",
          `unused:${column.number}`,
          `Month ${column.number} has a due but no winner, auction or payments. It will not be imported.`,
        );
      }
      continue;
    }
    if (column.number !== held.length + 1) {
      add("fix", `order:${column.number}`, `Month ${column.number} has entries but month ${held.length + 1} does not.`);
      break;
    }
    held.push(column);
  }
  if (held.length > seatCount) {
    add("fix", "tooMany", `There are ${held.length} months but only ${seatCount} seats.`);
  }

  const months: Analysis["months"] = [];
  const out: ImportPayload["months"] = [];
  const used = new Map<number, number>(); // seat row -> month that it won
  let billed = 0;
  let paid = 0;
  const terms = { chitValuePaise: chit ?? 0, seatCount, rounding: settings.rounding, roundingUnitPaise: 100 };
  const canCalculate = !!chit && rate !== null && seatCount >= 2 && seatCount <= 200;

  // Winners chosen by the owner are taken first, so that guesses avoid them.
  const chosenRows = new Set(Object.values(edits.winners));

  for (const { column, number } of held) {
    const readCell = (row: number, what: string, required: boolean): number | null => {
      const amount = readAmount(cell(row, column));
      if (amount.problem === "not_a_number") atCell("fix", row, column, `${what} is not an amount.`, "nan");
      else if (amount.problem === "too_precise") atCell("fix", row, column, `${what} has fractions of a paisa.`, "frac");
      else if (amount.paise === null && required) atCell("fix", row, column, `${what} is missing.`, "missing");
      return amount.problem ? null : amount.paise;
    };
    const isCompany = number === companyMonth;

    const winnerText = text(cell(ROW.winner, column));
    let winnerRow: number | null = edits.winners[number] ?? null;
    if (winnerRow !== null && !seats.some((s) => s.row === winnerRow)) winnerRow = null;
    if (winnerRow === null && winnerText) {
      // Only an exact name is matched. Among one person's seats, the first that has not won.
      winnerRow =
        seats.find((s) => nameKey(s.name) === nameKey(winnerText) && !used.has(s.row) && !chosenRows.has(s.row))
          ?.row ?? null;
    }
    if (winnerRow === null) {
      add("fix", `winner:${number}`, `Month ${number}: choose the winning seat for "${winnerText || "(blank)"}".`, {
        winnerMonth: number,
      });
    } else if (used.has(winnerRow)) {
      add("fix", `winner:${number}`, `Month ${number}: that seat already won in month ${used.get(winnerRow)}.`, {
        winnerMonth: number,
      });
    } else used.set(winnerRow, number);
    months.push({ number, column, winnerText, winnerRow });

    const sheetDate = readMonth(cell(ROW.month, column));
    const expectedDate = settings.startMonth ? addMonths(settings.startMonth, number - 1) : "";
    if (sheetDate && expectedDate && sheetDate !== expectedDate) {
      atCell("check", ROW.month, column, `month ${number} is dated ${sheetDate}, not ${expectedDate}.`, "date");
    }

    const due = readCell(ROW.due, "The due", true);
    const sheetKasir = readCell(ROW.kasir, "The kasir", false);
    let auction = 0;
    let formula: { duePaise: number; kasirPaise: number } | null = null;

    if (isCompany) {
      const written = readAmount(cell(ROW.auction, column)).paise;
      if (written) {
        atCell("check", ROW.auction, column, `this is the company month, so ${formatINR(written)} is stored as no auction.`, "company");
      }
      if (canCalculate) formula = calculateCompanyMonth(terms);
    } else {
      const read = readCell(ROW.auction, "The auction amount", true);
      auction = read ?? 0;
      if (read !== null && canCalculate) {
        const result = calculateAuction(terms, rateForMonth(rates.map((r) => ({ fromMonthNumber: r.from, rateBps: r.bps })), number)!, read);
        if (read > chit!) atCell("fix", ROW.auction, column, "the auction amount is more than the chit value.", "over");
        else if (read === chit) {
          atCell("check", ROW.auction, column, "the auction amount equals the chit value. It is probably a placeholder.", "placeholder");
        } else if (!result.ok) {
          atCell("check", ROW.auction, column, `the auction amount is below the commission of ${formatINR(result.commissionPaise)}.`, "low");
        } else formula = result.figures;
      }
    }

    if (formula && due !== null && due !== formula.duePaise) {
      atCell("check", ROW.due, column, `due is ${formatINR(due)} but the formula gives ${formatINR(formula.duePaise)}. The old figure is kept.`, "due");
    }
    if (formula && sheetKasir !== null && sheetKasir !== formula.kasirPaise) {
      atCell("check", ROW.kasir, column, `kasir is ${formatINR(sheetKasir)} but the formula gives ${formatINR(formula.kasirPaise)}. The old figure is kept.`, "kasir");
    }

    const payments = seats.map((seat) => {
      const amount = readCell(seat.row, "The payment", false) ?? 0;
      if (due !== null && amount > due) {
        atCell("fix", seat.row, column, `paid ${formatINR(amount)} is more than the due of ${formatINR(due)}.`, "overpaid");
      }
      return amount;
    });
    billed += (due ?? 0) * seatCount;
    paid += payments.reduce((s, p) => s + p, 0);

    const paidTo = text(cell(ROW.paidTo, column));
    const fullInstalment = canCalculate ? calculateCompanyMonth(terms).fullInstalmentPaise : 0;
    out.push({
      month_number: number,
      month_date: `${sheetDate ?? expectedDate}-01`,
      auction_paise: auction,
      due_paise: due ?? 0,
      kasir_paise: sheetKasir ?? fullInstalment - (due ?? 0),
      winner_seat: seats.findIndex((s) => s.row === winnerRow) + 1,
      paid_to: paidTo,
      payout_paid: settings.payoutsPaid && paidTo !== "",
      payments,
    });
  }

  const ready = issues.every((i) => i.severity === "check" && edits.kept[i.id]);
  return {
    issues,
    seats,
    leftOut,
    names,
    months,
    billedPaise: billed,
    paidPaise: paid,
    payload: ready
      ? {
          name: settings.groupName.trim(),
          chit_value_paise: chit!,
          seat_count: seatCount,
          start_month: `${settings.startMonth}-01`,
          due_day: dueDay,
          rounding: settings.rounding,
          company_month_number: companyMonth,
          rates,
          members: names.map((n) => ({ key: n.key, member_id: n.memberId || null, name: n.name })),
          seats: seats.map((s) => nameKey(s.name)),
          months: out,
          expected_billed_paise: billed,
          expected_paid_paise: paid,
        }
      : null,
  };
}
