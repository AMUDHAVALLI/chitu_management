import { Armchair, Phone } from "lucide-react";
import { Hero } from "@/components/hero";
import { SectionTitle } from "@/components/section-title";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/en";
import { seatLabels } from "@/lib/seat-label";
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

  // Every seat of those groups, to tell apart two seats held by one person.
  const groupIds = [...new Set(seats.map((s) => s.groups.id))];
  const [all, numbers] = await Promise.all([
    supabase.from("seats").select("id, seat_number, member_id, group_id").in("group_id", groupIds),
    supabase.from("members").select("id, member_no"),
  ]);
  const labels = new Map(
    groupIds.flatMap((group) => [
      ...seatLabels((all.data ?? []).filter((s) => s.group_id === group), numbers.data ?? []),
    ]),
  );

  const isOwner = user.role === "owner";
  const others = isOwner
    ? (await supabase.from("members").select("id, name").neq("id", member.id).order("name")).data
    : null;

  return (
    <>
      <Hero title={member.name} eyebrow={`${t.members.id} ${t.members.code(member.member_no)}`}>
        {member.phone && (
          <a className="flex w-fit items-center gap-2 rounded-full bg-white/20 px-4 py-2 font-semibold" href={`tel:${member.phone}`}>
            <Phone aria-hidden="true" className="size-4" />
            {member.phone}
          </a>
        )}
      </Hero>

      <SectionTitle icon={Armchair}>{t.members.seats}</SectionTitle>
      {seats.length === 0 && <p className="text-muted-foreground">{t.members.noSeats}</p>}
      <ul className="grid gap-2">
        {seats.map((seat) => (
          <li key={seat.id}>
            <Link className="block panel" href={`/groups/${seat.groups.id}`}>
              {seat.groups.name}: {labels.get(seat.id)}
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
