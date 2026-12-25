"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { formatINR } from "@/lib/calc/money";
import { t } from "@/lib/i18n/en";
import {
  analyse,
  cellName,
  guessSettings,
  noEdits,
  type Edits,
  type Issue,
  type SheetSettings,
} from "@/lib/import/analyse";
import type { SheetGrid } from "@/lib/import/workbook";
import { importSheet } from "./actions";

type Props = {
  grid: SheetGrid;
  members: { id: string; name: string }[];
  onSaved: (members: { id: string; name: string }[]) => void;
};

/** Typed, then applied: an issue must not vanish while its correction is half typed. */
function Correction({ issue, apply }: { issue: Issue; apply: (value: string) => void }) {
  const [value, setValue] = useState(issue.cell!.value);
  return (
    <div className="flex gap-2">
      <Input
        aria-label={`${t.import.correct} ${cellName(issue.cell!.row, issue.cell!.column)}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button type="button" variant="outline" onClick={() => apply(value)}>
        {t.import.apply}
      </Button>
    </div>
  );
}

export function SheetEditor({ grid, members, onSaved }: Props) {
  const [settings, setSettings] = useState<SheetSettings>(() => guessSettings(grid));
  const [edits, setEdits] = useState<Edits>(noEdits);
  const [result, setResult] = useState<{ error?: string; groupId?: string }>({});
  const [saving, startSaving] = useTransition();

  if (result.groupId) {
    return (
      <section className="rounded-lg border p-3" data-testid={`sheet-${grid.name}`}>
        <h2 className="text-lg font-semibold">{grid.name}</h2>
        <Link href={`/groups/${result.groupId}`} className="underline">
          {t.import.saved}
        </Link>
      </section>
    );
  }

  const analysis = analyse(grid, settings, edits, members);
  const set = <K extends keyof SheetSettings>(key: K, value: SheetSettings[K]) =>
    setSettings({ ...settings, [key]: value });
  const change = (part: Partial<Edits>) => setEdits({ ...edits, ...part });
  const columns = Math.max(1, ...grid.rows.map((r) => r.length));

  const textSetting = (key: "groupName" | "chitValue" | "commission" | "dueDay" | "companyMonth" | "laterRateMonth" | "laterRate", label: string) => (
    <Field label={label}>
      <Input value={settings[key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );

  const save = () =>
    startSaving(async () => {
      const saved = await importSheet(analysis.payload!);
      if ("error" in saved) setResult({ error: saved.error });
      else {
        setResult({ groupId: saved.groupId });
        onSaved(saved.members);
      }
    });

  return (
    <section className="grid gap-3 rounded-lg border p-3" data-testid={`sheet-${grid.name}`}>
      <h2 className="text-lg font-semibold">{grid.name}</h2>
      {textSetting("groupName", t.groups.name)}
      {textSetting("chitValue", t.groups.chitValue)}
      <div className="grid grid-cols-2 gap-2">
        <Field label={t.groups.startMonth}>
          <Input type="month" value={settings.startMonth} onChange={(e) => set("startMonth", e.target.value)} />
        </Field>
        {textSetting("dueDay", t.groups.dueDay)}
        {textSetting("commission", t.groups.commission)}
        {textSetting("companyMonth", t.groups.companyMonth)}
        {textSetting("laterRateMonth", t.import.later)}
        {textSetting("laterRate", t.import.laterRate)}
      </div>
      <Field label={t.groups.rounding}>
        <NativeSelect value={settings.rounding} onChange={(e) => set("rounding", e.target.value as SheetSettings["rounding"])}>
          {Object.entries(t.groups.roundingModes).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t.import.nameColumn}>
        <NativeSelect
          value={settings.nameColumn}
          onChange={(e) => {
            set("nameColumn", Number(e.target.value));
            setEdits(noEdits());
          }}
        >
          {Array.from({ length: columns }, (_, c) => (
            <option key={c} value={c}>
              {cellName(0, c).replace("1", "")}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5"
          checked={settings.payoutsPaid}
          onChange={(e) => set("payoutsPaid", e.target.checked)}
        />
        {t.import.payoutsPaid}
      </label>

      {analysis.leftOut.length > 0 && (
        <div>
          <h3 className="font-semibold">{t.import.leftOut}</h3>
          {analysis.leftOut.map((row) => (
            <p key={row.row} className="flex items-center justify-between gap-2">
              <span>
                {row.row + 1}: {row.name}
              </span>
              <Button type="button" variant="outline" onClick={() => change({ excludedRows: { ...edits.excludedRows, [row.row]: false } })}>
                {t.import.include}
              </Button>
            </p>
          ))}
        </div>
      )}

      <details>
        <summary className="cursor-pointer py-1 font-semibold">
          {t.import.names} ({analysis.names.length})
        </summary>
        <div className="grid gap-2">
          {analysis.names.map((name) => (
            <Field key={name.key} label={`${name.name}, ${t.import.seatCount(name.seats)}`}>
              <NativeSelect value={name.memberId} onChange={(e) => change({ members: { ...edits.members, [name.key]: e.target.value } })}>
                <option value="">{t.import.newMember}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ))}
        </div>
      </details>

      {analysis.months.length > 0 && (
        <div className="grid gap-2">
          <h3 className="font-semibold">{t.import.winners}</h3>
          {analysis.months.map((month) => (
            <Field key={month.number} label={`${t.month.heading(month.number, t.import.written(month.winnerText))}`}>
              <NativeSelect
                value={month.winnerRow ?? ""}
                onChange={(e) => {
                  const winners = { ...edits.winners };
                  if (e.target.value === "") delete winners[month.number];
                  else winners[month.number] = Number(e.target.value);
                  change({ winners });
                }}
              >
                <option value="">{t.auction.chooseWinner}</option>
                {analysis.seats.map((seat, i) => (
                  <option key={seat.row} value={seat.row}>
                    {t.seats.seat(i + 1)}: {seat.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ))}
        </div>
      )}

      <div className="grid gap-2" data-testid="issues">
        <h3 className="font-semibold">
          {t.import.toFix(analysis.issues.filter((i) => i.severity === "fix" || !edits.kept[i.id]).length)}
        </h3>
        {analysis.issues.map((issue) => (
          <div key={issue.id} className={`grid gap-2 rounded-lg p-2 ${issue.severity === "fix" ? "bg-red-100" : "bg-amber-100"}`}>
            <p className="text-sm">{issue.message}</p>
            {issue.cell && <Correction key={issue.cell.value} issue={issue} apply={(value) => change({ cells: { ...edits.cells, [`${issue.cell!.row}:${issue.cell!.column}`]: value } })} />}
            {issue.id.startsWith("noname:") && (
              <Button type="button" variant="outline" onClick={() => change({ excludedRows: { ...edits.excludedRows, [issue.cell!.row]: true } })}>
                {t.import.leaveOut}
              </Button>
            )}
            {issue.severity === "check" && (
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={!!edits.kept[issue.id]}
                  onChange={(e) => change({ kept: { ...edits.kept, [issue.id]: e.target.checked } })}
                />
                {t.import.keep}
              </label>
            )}
          </div>
        ))}
      </div>

      {Object.keys(edits.cells).length > 0 && (
        <div>
          <h3 className="font-semibold">{t.import.corrections}</h3>
          {Object.entries(edits.cells).map(([key, value]) => {
            const [row, column] = key.split(":").map(Number);
            return (
              <p key={key} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {cellName(row, column)}: {String(grid.rows[row]?.[column] ?? "-")} → {value || "-"}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const cells = { ...edits.cells };
                    delete cells[key];
                    change({ cells });
                  }}
                >
                  {t.import.undo}
                </Button>
              </p>
            );
          })}
        </div>
      )}

      {analysis.payload && (
        <details open>
          <summary className="cursor-pointer py-1 font-semibold">{t.import.preview}</summary>
          <div className="overflow-x-auto">
            <table className="border-collapse text-sm whitespace-nowrap">
              <thead>
                <tr>
                  <th className="border px-2" />
                  {analysis.payload.months.map((m) => (
                    <th key={m.month_number} className="border px-2">
                      {m.month_number}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    [t.month.winner, (m) => t.seats.seat(m.winner_seat)],
                    [t.month.auction, (m) => formatINR(m.auction_paise)],
                    [t.preview.due, (m) => formatINR(m.due_paise)],
                    [t.month.payout, (m) => (m.payout_paid ? t.money.paid : t.money.pending)],
                  ] as [string, (m: NonNullable<typeof analysis.payload>["months"][number]) => string][]
                ).map(([label, value]) => (
                  <tr key={label}>
                    <th className="border px-2 text-left">{label}</th>
                    {analysis.payload!.months.map((m) => (
                      <td key={m.month_number} className="border px-2 text-right">
                        {value(m)}
                      </td>
                    ))}
                  </tr>
                ))}
                {analysis.seats.map((seat, i) => (
                  <tr key={seat.row}>
                    <th className="border px-2 text-left">
                      {i + 1}. {seat.name}
                      {seat.hidden && ` (${t.import.hidden})`}
                    </th>
                    {analysis.payload!.months.map((m) => (
                      <td key={m.month_number} className="border px-2 text-right">
                        {formatINR(m.payments[i])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <p data-testid="import-totals">
        {t.import.totals(
          formatINR(analysis.billedPaise),
          formatINR(analysis.paidPaise),
          formatINR(analysis.billedPaise - analysis.paidPaise),
        )}
      </p>
      {result.error && (
        <p role="alert" className="text-destructive">
          {result.error}
        </p>
      )}
      <Button type="button" disabled={!analysis.payload || saving} onClick={save}>
        {saving ? t.import.saving : t.import.save}
      </Button>
    </section>
  );
}
