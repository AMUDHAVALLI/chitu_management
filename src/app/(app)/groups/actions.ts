"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { dbMessage } from "@/lib/db-errors";
import { readForm, type FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import {
  assignSeatsSchema,
  groupSettingsSchema,
  newGroupSchema,
  rateSchema,
  seatSchema,
} from "@/lib/validation/schemas";

export async function createGroup(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(newGroupSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const result = await supabase.rpc("create_group", {
    p_name: data.name,
    p_chit_value_paise: data.chitValue,
    p_seat_count: data.seatCount,
    p_start_month: data.startMonth,
    p_due_day: data.dueDay,
    p_rounding: data.rounding,
    p_rate_bps: data.commission,
    p_company_month_number: data.companyMonth ?? undefined,
  });
  if (result.error) return { error: t.errors.generic };

  revalidatePath("/groups");
  redirect(`/groups/${result.data}`);
}

export async function saveGroupSettings(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(groupSettingsSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const result = await supabase
    .from("groups")
    .update({
      name: data.name,
      start_month: data.startMonth,
      due_day: data.dueDay,
      rounding: data.rounding,
      company_month_number: data.companyMonth,
      company_seat_id: data.companyMonth === null ? null : data.companySeatId,
    })
    .eq("id", data.groupId)
    .select("id")
    .single();
  if (result.error) {
    return { error: result.error.code === "23514" ? t.errors.companyMonth : dbMessage(result.error) };
  }
  revalidatePath(`/groups/${data.groupId}`);
  return { ok: true };
}

export async function deleteDraftGroup(
  groupId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireOwner();
  if (form.get("confirm") !== "yes") return { error: t.groups.deleteConfirm };

  const supabase = await createClient();
  const result = await supabase.from("groups").delete().eq("id", groupId).select("id").single();
  if (result.error) return { error: t.errors.generic };
  revalidatePath("/groups");
  redirect("/groups");
}

export async function saveRate(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(rateSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const existing = await supabase
    .from("commission_rates")
    .select("id")
    .eq("group_id", data.groupId)
    .eq("from_month_number", data.fromMonth)
    .maybeSingle();
  const result = existing.data
    ? await supabase
        .from("commission_rates")
        .update({ rate_bps: data.commission })
        .eq("id", existing.data.id)
    : await supabase.from("commission_rates").insert({
        group_id: data.groupId,
        rate_bps: data.commission,
        from_month_number: data.fromMonth,
      });
  if (result.error) return { error: t.errors.fromMonth };
  revalidatePath(`/groups/${data.groupId}`);
  return { ok: true };
}

export async function removeRate(groupId: string, rateId: string): Promise<FormState> {
  await requireOwner();
  const supabase = await createClient();
  const result = await supabase.from("commission_rates").delete().eq("id", rateId).select("id").single();
  if (result.error) return { error: t.errors.generic };
  revalidatePath(`/groups/${groupId}`);
  return { ok: true };
}

export async function saveSeat(
  groupId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(seatSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const [seat, months] = await Promise.all([
    supabase.from("seats").select("member_id").eq("id", data.seatId).eq("group_id", groupId).single(),
    supabase.from("months").select("id", { count: "exact", head: true }).eq("group_id", groupId),
  ]);
  if (seat.error || months.error) return { error: t.errors.generic };

  // After the first auction a change of member is a transfer, recorded with its reason.
  if (months.count && seat.data.member_id !== data.memberId) {
    const moved = await supabase.rpc("transfer_seat", {
      p_seat: data.seatId,
      p_member: data.memberId as string,
      p_collected_through: data.collectedThrough as string,
      p_reason: String(form.get("reason") ?? ""),
    });
    if (moved.error) return { error: dbMessage(moved.error) };
  }

  const result = await supabase
    .from("seats")
    .update({
      member_id: data.memberId,
      collected_through: data.memberId ? data.collectedThrough : null,
      collector_id: data.collectorId,
    })
    .eq("id", data.seatId)
    .eq("group_id", groupId)
    .select("id")
    .single();
  if (result.error) return { error: t.errors.generic };
  revalidatePath(`/groups/${groupId}`);
  return { ok: true };
}

export async function assignSeats(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { data, error } = readForm(assignSeatsSchema, form);
  if (!data) return { error };

  const supabase = await createClient();
  const result = await supabase.rpc("assign_seats", {
    p_group: data.groupId,
    p_member: data.memberId,
    p_count: data.count,
  });
  if (result.error) {
    const full = result.error.message.includes("NOT_ENOUGH_SEATS");
    return { error: full ? t.errors.notEnoughSeats : t.errors.generic };
  }
  revalidatePath(`/groups/${data.groupId}`);
  return { ok: true };
}
