"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner, requireUser } from "@/lib/auth";
import { parseRupees } from "@/lib/calc/money";
import { dbMessage } from "@/lib/db-errors";
import { readForm, type FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import {
  correctionSchema,
  monthSchema,
  payoutSchema,
  reasonSchema,
  receiptSchema,
} from "@/lib/validation/schemas";

/** Balances appear on many pages, so refresh them all after any money change. */
function done(result: { error: { message: string } | null }): FormState {
  if (result.error) return { error: dbMessage(result.error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function confirmMonth(
  groupId: string,
  monthNumber: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(monthSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const result = await supabase.rpc("confirm_month", {
    p_group: groupId,
    p_month_number: monthNumber,
    p_winner_seat: data.winnerSeatId,
    // Null marks the company month; the generated type does not allow for it.
    p_auction_paise: (data.auction ?? null) as number,
    p_expected_due_paise: data.expectedDue,
  });
  if (result.error) return { error: dbMessage(result.error) };
  revalidatePath("/", "layout");
  redirect(`/months/${result.data}`);
}

export async function correctMonth(monthId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(correctionSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  return done(
    await supabase.rpc("correct_month", {
      p_month: monthId,
      p_winner_seat: data.winnerSeatId,
      p_auction_paise: (data.auction ?? null) as number,
      p_expected_due_paise: data.expectedDue,
      p_reason: data.reason,
    }),
  );
}

/**
 * One payment. The form carries a field "bill:<id>" for each bill it covers,
 * and optionally "total", which the split must add up to exactly.
 */
export async function recordReceipt(_: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const { data, error } = readForm(receiptSchema, form);
  if (!data) return { error };

  const allocations: { bill_id: string; amount_paise: number }[] = [];
  for (const [key, value] of form) {
    if (!key.startsWith("bill:") || typeof value !== "string" || !value.trim()) continue;
    const paise = parseRupees(value);
    if (paise === null) return { error: t.errors.amount };
    if (paise > 0) allocations.push({ bill_id: key.slice(5), amount_paise: paise });
  }
  if (allocations.length === 0) return { error: t.errors.nothingToPay };

  const total = form.get("total");
  if (typeof total === "string") {
    const sum = allocations.reduce((s, a) => s + a.amount_paise, 0);
    if (parseRupees(total) !== sum) return { error: t.errors.splitMismatch };
  }

  const supabase = await createClient();
  return done(
    await supabase.rpc("record_receipt", {
      p_request_id: data.requestId,
      p_allocations: allocations,
      p_paid_on: data.paidOn,
      p_mode: data.mode,
      p_reference: data.reference ?? undefined,
    }),
  );
}

export async function cancelReceipt(receiptId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(reasonSchema, form);
  if (!data) return { error };
  const supabase = await createClient();
  return done(await supabase.rpc("cancel_receipt", { p_receipt: receiptId, p_reason: data.reason }));
}

export async function recordPayout(monthId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(payoutSchema, form);
  if (!data) return { error };
  const supabase = await createClient();
  return done(
    await supabase.rpc("record_payout", {
      p_request_id: data.requestId,
      p_month: monthId,
      p_amount_paise: data.amount,
      p_paid_on: data.paidOn,
      p_mode: data.mode,
      p_reference: data.reference ?? undefined,
    }),
  );
}

export async function cancelPayout(payoutId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(reasonSchema, form);
  if (!data) return { error };
  const supabase = await createClient();
  return done(await supabase.rpc("cancel_payout", { p_payout: payoutId, p_reason: data.reason }));
}

export async function closeMonth(monthId: string): Promise<FormState> {
  await requireOwner();
  const supabase = await createClient();
  return done(await supabase.rpc("close_month", { p_month: monthId }));
}

export async function reopenMonth(monthId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(reasonSchema, form);
  if (!data) return { error };
  const supabase = await createClient();
  return done(await supabase.rpc("reopen_month", { p_month: monthId, p_reason: data.reason }));
}
