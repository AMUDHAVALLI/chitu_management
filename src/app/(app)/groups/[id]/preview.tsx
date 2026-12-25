"use client";

import { useState } from "react";
import { Field } from "@/components/field";
import { Figures } from "@/components/figures";
import { Input } from "@/components/ui/input";
import {
  calculateAuction,
  calculateCompanyMonth,
  rateForMonth,
  type GroupTerms,
  type MonthFigures,
  type RateChange,
} from "@/lib/calc/chit";
import { formatINR, parseRupees } from "@/lib/calc/money";
import { t } from "@/lib/i18n/en";

type Props = { terms: GroupTerms; rates: RateChange[]; companyMonth: number | null };

export function Preview({ terms, rates, companyMonth }: Props) {
  const [month, setMonth] = useState("1");
  const [auction, setAuction] = useState("");

  const monthNumber = /^\d+$/.test(month) ? Number(month) : 0;
  const inRange = monthNumber >= 1 && monthNumber <= terms.seatCount;
  const isCompany = inRange && monthNumber === companyMonth;

  let figures: MonthFigures | null = null;
  let problem: string | null = inRange ? null : t.errors.fromMonth;

  if (isCompany) {
    figures = calculateCompanyMonth(terms);
  } else if (inRange && auction.trim()) {
    const paise = parseRupees(auction);
    const rate = rateForMonth(rates, monthNumber);
    if (paise === null || rate === null) {
      problem = t.errors.amount;
    } else {
      const result = calculateAuction(terms, rate, paise);
      if (result.ok) figures = result.figures;
      else if (result.error === "below_commission") {
        problem = t.preview.belowCommission(formatINR(result.commissionPaise));
      } else problem = t.preview.notBelowChit;
    }
  }

  return (
    <section className="grid gap-3 rounded-lg border p-3">
      <h2 className="text-lg font-semibold">{t.preview.title}</h2>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t.preview.month}>
          <Input inputMode="numeric" value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
        <Field label={t.preview.auction}>
          <Input
            inputMode="decimal"
            value={isCompany ? "" : auction}
            disabled={isCompany}
            onChange={(e) => setAuction(e.target.value)}
          />
        </Field>
      </div>
      {isCompany && <p>{t.preview.company}</p>}
      {problem && <p className="text-destructive">{problem}</p>}
      {figures && <Figures figures={figures} />}
    </section>
  );
}
