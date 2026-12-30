import { notFound, redirect } from "next/navigation";
import { AuctionForm } from "@/components/auction-form";
import { requireOwner } from "@/lib/auth";
import { rateForMonth } from "@/lib/calc/chit";
import { formatMonth } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { seatLabels } from "@/lib/seat-label";
import { createClient } from "@/lib/supabase/server";
import { confirmMonth } from "../../../money-actions";

export default async function AuctionPage({ params }: PageProps<"/groups/[id]/auction">) {
  await requireOwner();
  const { id } = await params;
  const supabase = await createClient();

  const { data: group } = await supabase.from("groups").select("*").eq("id", id).maybeSingle();
  if (!group) notFound();
  const [seats, members, months, rates] = await Promise.all([
    supabase.from("seats").select("id, seat_number, member_id").eq("group_id", id).order("seat_number"),
    supabase.from("members").select("id, member_no, name"),
    supabase.from("months").select("winner_seat_id").eq("group_id", id),
    supabase.from("commission_rates").select("*").eq("group_id", id),
  ]);
  if (!seats.data || !months.data || !rates.data) throw new Error("Could not load the group.");

  const monthNumber = months.data.length + 1;
  if (monthNumber > group.seat_count) redirect(`/groups/${id}`);

  const company = group.company_month_number === monthNumber;
  const reserved = (group.company_month_number ?? 0) > monthNumber ? group.company_seat_id : null;
  const won = new Set(months.data.map((m) => m.winner_seat_id));
  const names = new Map(members.data?.map((m) => [m.id, m.name]));
  const labels = seatLabels(seats.data, members.data ?? []);
  const eligible = seats.data.filter((s) =>
    company ? s.id === group.company_seat_id : !won.has(s.id) && s.id !== reserved,
  );
  const date = new Date(`${group.start_month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + monthNumber - 1);

  const rateBps = rateForMonth(
    rates.data.map((r) => ({ fromMonthNumber: r.from_month_number, rateBps: r.rate_bps })),
    monthNumber,
  )!;

  const blocked = seats.data.some((s) => !s.member_id)
    ? t.db.SEATS_EMPTY
    : company && !group.company_seat_id
      ? t.db.NO_COMPANY_SEAT
      : null;

  return (
    <>
      <h1 className="text-2xl font-bold">{group.name}</h1>
      <h2 className="text-lg font-semibold">
        {t.auction.title(monthNumber, formatMonth(date.toISOString()))}
      </h2>
      {blocked ? (
        <p className="text-destructive">{blocked}</p>
      ) : (
        <AuctionForm
          action={confirmMonth.bind(null, group.id, monthNumber)}
          submit={t.auction.confirm}
          terms={{
            chitValuePaise: group.chit_value_paise,
            seatCount: group.seat_count,
            rounding: group.rounding,
            roundingUnitPaise: group.rounding_unit_paise,
          }}
          rateBps={rateBps}
          company={company}
          seats={eligible.map((s) => ({
            id: s.id,
            label: `${labels.get(s.id)}: ${names.get(s.member_id!) ?? t.seats.empty}`,
          }))}
        />
      )}
    </>
  );
}
