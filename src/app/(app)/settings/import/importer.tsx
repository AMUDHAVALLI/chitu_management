"use client";

import { useState } from "react";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n/en";
import { toGrids, type SheetGrid } from "@/lib/import/workbook";
import { SheetEditor } from "./sheet-editor";

type Member = { id: string; name: string };

export function Importer({ initialMembers }: { initialMembers: Member[] }) {
  const [members, setMembers] = useState(initialMembers);
  const [grids, setGrids] = useState<SheetGrid[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");

  // The file is read on this device; only the figures you approve are sent.
  async function open(file: File | undefined) {
    setError("");
    setGrids([]);
    setSelected([]);
    if (!file) return;
    try {
      // The browser build: the default entry drags in Node-only modules.
      const { default: ExcelJS } = await import("exceljs/dist/exceljs.min.js");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      setGrids(toGrids(workbook));
    } catch {
      setError(t.import.unreadable);
    }
  }

  return (
    <>
      <Field label={t.import.choose}>
        <Input type="file" accept=".xlsx" onChange={(e) => open(e.target.files?.[0])} />
      </Field>
      {error && <p className="text-destructive">{error}</p>}

      {grids.length > 0 && (
        <fieldset className="rounded-lg border p-3">
          <legend className="font-semibold">{t.import.sheets}</legend>
          {grids.map((grid) => (
            <label key={grid.name} className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                className="size-5"
                checked={selected.includes(grid.name)}
                onChange={(e) =>
                  setSelected(e.target.checked ? [...selected, grid.name] : selected.filter((n) => n !== grid.name))
                }
              />
              {grid.name}
            </label>
          ))}
        </fieldset>
      )}

      {grids
        .filter((g) => selected.includes(g.name))
        .map((grid) => (
          <SheetEditor key={grid.name} grid={grid} members={members} onSaved={setMembers} />
        ))}
    </>
  );
}
