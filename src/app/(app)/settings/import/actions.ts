"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import { dbMessage } from "@/lib/db-errors";
import { t } from "@/lib/i18n/en";
import type { ImportPayload } from "@/lib/import/analyse";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const paise = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const count = z.number().int().min(1).max(200);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const payloadSchema = z.object({
  name: z.string().trim().min(1).max(100),
  chit_value_paise: paise.min(1),
  seat_count: count.min(2),
  start_month: date,
  due_day: z.number().int().min(1).max(31),
  rounding: z.enum(["keep_paise", "round_up", "round_down"]),
  company_month_number: count.nullable(),
  rates: z.array(z.object({ from: count, bps: z.number().int().min(0).max(10000) })).min(1).max(2),
  members: z.array(z.object({ key: z.string(), member_id: z.uuid().nullable(), name: z.string().trim().min(1).max(100) })).max(200),
  seats: z.array(z.string()).max(200),
  months: z
    .array(
      z.object({
        month_number: count,
        month_date: date,
        auction_paise: paise,
        due_paise: paise,
        kasir_paise: z.number().int(),
        winner_seat: count,
        paid_to: z.string().max(200),
        payout_paid: z.boolean(),
        payments: z.array(paise).max(200),
      }),
    )
    .max(200),
  expected_billed_paise: paise,
  expected_paid_paise: paise,
});

export type ImportResult =
  | { error: string }
  | { groupId: string; members: { id: string; name: string }[] };

/** The database checks every figure again and saves the sheet all at once or not at all. */
export async function importSheet(payload: ImportPayload): Promise<ImportResult> {
  await requireOwner();
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success) return { error: t.db.BAD_IMPORT };

  const supabase = await createClient();
  const result = await supabase.rpc("import_group", { p: parsed.data as unknown as Json });
  if (result.error) return { error: dbMessage(result.error) };

  const members = await supabase.from("members").select("id, name").order("name");
  revalidatePath("/", "layout");
  return { groupId: result.data, members: members.data ?? [] };
}
