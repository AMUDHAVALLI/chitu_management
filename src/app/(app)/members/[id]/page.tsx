import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { saveMember } from "../actions";
import { MemberFields } from "../member-fields";
import { MemberHistory } from "./history";

export default async function MemberPage({ params }: PageProps<"/members/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();

  const { data: member } = await supabase.from("members").select("*").eq("id", id).maybeSingle();
  if (!member) notFound();

  const { data: seats, error } = await supabase
    .from("seats")
    .select("id, seat_number, member_id, groups!seats_group_id_fkey(id, name)")
    .or(`member_id.eq.${member.id},collected_through.eq.${member.id}`)
    .order("seat_number");
  if (error) throw new Error(error.message);

  const isOwner = user.role === "owner";
  const others = isOwner
    ? (await supabase.from("members").select("id, name").neq("id", member.id).order("name")).data
    : null;

  return (
    <>
      <h1 className="text-2xl font-bold">{member.name}</h1>
      {member.phone && (
        <a className="underline" href={`tel:${member.phone}`}>
          {member.phone}
        </a>
      )}

      <h2 className="text-lg font-semibold">{t.members.seats}</h2>
      {seats.length === 0 && <p className="text-muted-foreground">{t.members.noSeats}</p>}
      <ul className="grid gap-2">
        {seats.map((seat) => (
          <li key={seat.id}>
            <Link className="block rounded-lg border p-3" href={`/groups/${seat.groups.id}`}>
              {seat.groups.name}: {t.seats.seat(seat.seat_number)}
              {seat.member_id !== member.id && ` (${t.seats.paidThrough})`}
            </Link>
          </li>
        ))}
      </ul>

      <MemberHistory supabase={supabase} memberId={member.id} user={user} />

      {isOwner && (
        <ActionForm action={saveMember.bind(null, member.id)} submit={t.common.save}>
          <MemberFields member={member} others={others ?? []} />
        </ActionForm>
      )}
    </>
  );
}
