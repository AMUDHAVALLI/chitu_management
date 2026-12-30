/**
 * One description of a report, used for both Excel and PDF so that the two
 * can never show different figures. Money stays in paise until it is written.
 */
import { formatPercent } from "@/lib/calc/money";
import { formatDate, formatMonth } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { billLabel } from "@/lib/seat-label";
import { pendingByPayer, type ReportBill } from "@/lib/reports";

export type ColumnType = "text" | "number" | "money";
export type Cell = string | number | null;
export type Section = {
  heading: string;
  columns: { label: string; type: ColumnType; width: number }[];
  rows: Cell[][];
  total?: Cell[];
};
export type Report = {
  title: string;
  subtitle: string;
  summary: { label: string; value: Cell; type: ColumnType }[];
  sections: Section[];
};

export type StatementBill = ReportBill & {
  id: string;
  group_name: string;
  seat_number: number;
  member_no: number | null;
  member_seat: number | null;
  member_id: string;
  month_number: number;
  status: "pending" | "part_paid" | "paid";
};

const col = (label: string, type: ColumnType = "text", width = 14) => ({ label, type, width });
const money = (label: string) => col(label, "money", 14);
const add = <T>(rows: T[], value: (row: T) => number) => rows.reduce((s, r) => s + value(r), 0);
const r = t.reports;

export function pendingReport(
  bills: StatementBill[],
  phones: Map<string, string | null>,
  today: string,
): Report {
  const rows = pendingByPayer(bills).flatMap((payer) =>
    payer.bills.map((b) => [
      payer.name,
      phones.get(payer.id) ?? "",
      b.member_name,
      b.group_name,
      billLabel(b),
      formatMonth(b.month_date),
      formatDate(b.due_date),
      b.amount_paise,
      b.paid_paise,
      b.balance_paise,
    ]),
  );
  const open = bills.filter((b) => b.balance_paise > 0);
  const total = add(open, (b) => b.balance_paise);
  return {
    title: r.pending,
    subtitle: r.asOn(formatDate(today)),
    summary: [{ label: t.pending.total, value: total, type: "money" }],
    sections: [
      {
        heading: r.pending,
        columns: [
          col(r.payer, "text", 20), col(t.members.phone), col(t.seats.member, "text", 20), col(t.collect.group, "text", 18),
          col(t.members.id, "text", 9), col(r.month, "text", 10), col(t.month.due, "text", 12),
          money(t.money.billed), money(t.money.paid), money(t.money.pending),
        ],
        rows,
        total: [r.total, null, null, null, null, null, null,
          add(open, (b) => b.amount_paise), add(open, (b) => b.paid_paise), total],
      },
    ],
  };
}

export function monthReport(
  groupName: string,
  month: {
    month_number: number; month_date: string; type: "auction" | "company"; auction_paise: number;
    payout_paise: number; commission_paise: number; due_paise: number; kasir_paise: number; rounding_diff_paise: number;
  },
  winner: string,
  payoutPaidPaise: number,
  bills: StatementBill[],
): Report {
  const ordered = [...bills].sort((a, b) => (a.member_no ?? 0) - (b.member_no ?? 0) || a.seat_number - b.seat_number);
  const figure = (label: string, value: number) => ({ label, value, type: "money" as const });
  return {
    title: r.month_statement,
    subtitle: `${groupName}, ${t.month.heading(month.month_number, formatMonth(month.month_date))}`,
    summary: [
      { label: t.month.winner, value: winner, type: "text" },
      figure(t.month.auction, month.auction_paise),
      figure(t.preview.payout, month.payout_paise),
      figure(t.month.paidOut, payoutPaidPaise),
      figure(t.preview.commission, month.commission_paise),
      figure(t.preview.due, month.due_paise),
      figure(t.preview.kasir, month.kasir_paise),
      figure(t.preview.difference, month.rounding_diff_paise),
      figure(t.money.collected, add(bills, (b) => b.paid_paise)),
      figure(t.money.pending, add(bills, (b) => b.balance_paise)),
    ],
    sections: [
      {
        heading: t.month.bills,
        columns: [col(t.members.id, "text", 9), col(t.seats.member, "text", 24), money(t.money.billed),
          money(t.money.paid), money(t.money.pending), col(t.collect.status, "text", 10)],
        rows: ordered.map((b) => [billLabel(b), b.member_name, b.amount_paise, b.paid_paise, b.balance_paise, t.money.status[b.status]]),
        total: [null, r.total, add(bills, (b) => b.amount_paise), add(bills, (b) => b.paid_paise),
          add(bills, (b) => b.balance_paise), null],
      },
    ],
  };
}

export function commissionReport(
  groups: { id: string; name: string }[],
  months: { group_id: string; month_number: number; month_date: string; commission_bps: number; commission_paise: number }[],
  from: string, // "YYYY-MM", or "" for no limit
  to: string,
): Report {
  const names = new Map(groups.map((g) => [g.id, g.name]));
  const chosen = months
    .filter((m) => (!from || m.month_date.slice(0, 7) >= from) && (!to || m.month_date.slice(0, 7) <= to))
    .sort((a, b) => a.month_date.localeCompare(b.month_date) || (names.get(a.group_id) ?? "").localeCompare(names.get(b.group_id) ?? ""));
  const total = add(chosen, (m) => m.commission_paise);
  return {
    title: r.commission,
    subtitle: from || to ? r.range(from || r.start, to || r.now) : r.allMonths,
    summary: [{ label: r.commission, value: total, type: "money" }],
    sections: [
      {
        heading: r.commission,
        columns: [col(r.month, "text", 10), col(t.collect.group, "text", 24), col(r.monthNumber, "number", 8),
          col(r.rate, "text", 8), money(t.preview.commission)],
        rows: chosen.map((m) => [formatMonth(m.month_date), names.get(m.group_id) ?? "", m.month_number,
          formatPercent(m.commission_bps), m.commission_paise]),
        total: [r.total, null, null, null, total],
      },
    ],
  };
}

export function memberReport(
  member: { id: string; member_no: number; name: string },
  bills: StatementBill[],
  payments: { paid_on: string; mode: string; reference: string | null; bill_id: string; amount_paise: number }[],
  wins: { group_name: string; seat: string; month_date: string; payout_paise: number }[],
  today: string,
): Report {
  const byBill = new Map(bills.map((b) => [b.id, b]));
  const own = bills.filter((b) => b.member_id === member.id);
  const others = bills.filter((b) => b.member_id !== member.id);
  const label = (b: StatementBill) =>
    b.member_id === member.id ? b.group_name : `${b.group_name} (${b.member_name})`;
  const paid = add(payments, (p) => p.amount_paise);
  return {
    title: r.member,
    subtitle: `${member.name} (${t.members.code(member.member_no)}), ${r.asOn(formatDate(today))}`,
    summary: [
      { label: t.member.balance, value: add(own, (b) => b.balance_paise), type: "money" },
      ...(others.length
        ? [{ label: t.member.forOthers, value: add(others, (b) => b.balance_paise), type: "money" as const }]
        : []),
    ],
    sections: [
      {
        heading: t.month.bills,
        columns: [col(t.collect.group, "text", 24), col(t.members.id, "text", 9), col(r.month, "text", 10),
          money(t.money.billed), money(t.money.paid), money(t.money.pending)],
        rows: bills.map((b) => [label(b), billLabel(b), formatMonth(b.month_date), b.amount_paise, b.paid_paise, b.balance_paise]),
        total: [r.total, null, null, add(bills, (b) => b.amount_paise), add(bills, (b) => b.paid_paise),
          add(bills, (b) => b.balance_paise)],
      },
      {
        heading: t.money.receipts,
        columns: [col(t.money.date, "text", 12), col(t.money.mode, "text", 10), col(t.money.reference, "text", 16),
          col(t.collect.group, "text", 24), col(t.members.id, "text", 9), money(t.collect.amount)],
        rows: [...payments]
          .sort((a, b) => a.paid_on.localeCompare(b.paid_on))
          .map((p) => {
            const bill = byBill.get(p.bill_id)!;
            const modes: Record<string, string> = { ...t.money.modes, imported: t.money.imported };
            return [formatDate(p.paid_on), modes[p.mode], p.reference ?? "", label(bill), billLabel(bill), p.amount_paise];
          }),
        total: [r.total, null, null, null, null, paid],
      },
      {
        heading: t.member.wins,
        columns: [col(t.collect.group, "text", 24), col(t.members.id, "text", 9), col(r.month, "text", 10), money(t.preview.payout)],
        rows: wins.map((w) => [w.group_name, w.seat, formatMonth(w.month_date), w.payout_paise]),
      },
    ],
  };
}
