"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Figures } from "@/components/figures";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { calculateAuction, calculateCompanyMonth, type GroupTerms, type MonthFigures } from "@/lib/calc/chit";
import { formatINR, parseRupees } from "@/lib/calc/money";
import type { FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  terms: GroupTerms;
  rateBps: number;
  company: boolean;
  seats: { id: string; label: string }[];
  winner?: string;
  auction?: string;
  askReason?: boolean;
};

export function AuctionForm(props: Props) {
  const [auction, setAuction] = useState(props.auction ?? "");
  const [winner, setWinner] = useState(props.winner ?? (props.company ? (props.seats[0]?.id ?? "") : ""));

  let figures: MonthFigures | null = null;
  let problem: string | null = null;
  if (props.company) {
    figures = calculateCompanyMonth(props.terms);
  } else if (auction.trim()) {
    const paise = parseRupees(auction);
    if (paise === null) problem = t.errors.amount;
    else {
      const result = calculateAuction(props.terms, props.rateBps, paise);
      if (result.ok) figures = result.figures;
      else if (result.error === "below_commission") {
        problem = t.preview.belowCommission(formatINR(result.commissionPaise));
      } else problem = t.preview.notBelowChit;
    }
  }

  return (
    <ActionForm action={props.action} submit={props.submit}>
      <Field label={t.auction.winner}>
        <NativeSelect name="winnerSeatId" value={winner} onChange={(e) => setWinner(e.target.value)}>
          {!props.company && <option value="">{t.auction.chooseWinner}</option>}
          {props.seats.map((seat) => (
            <option key={seat.id} value={seat.id}>
              {seat.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {props.company ? (
        <p>{t.preview.company}</p>
      ) : (
        <Field label={t.preview.auction}>
          <Input name="auction" inputMode="decimal" value={auction} onChange={(e) => setAuction(e.target.value)} />
        </Field>
      )}
      {problem && <p className="text-destructive">{problem}</p>}
      {figures && <Figures figures={figures} />}
      {/* The database recalculates and refuses to save if its due differs. */}
      <input type="hidden" name="expectedDue" value={figures?.duePaise ?? 0} />
      {props.askReason && (
        <Field label={t.money.reason}>
          <Input name="reason" required />
        </Field>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="checked" value="yes" className="size-5" />
        {t.auction.check}
      </label>
    </ActionForm>
  );
}
