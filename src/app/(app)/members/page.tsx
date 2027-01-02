import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/avatar";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { saveMember } from "./actions";
import { MemberFields } from "./member-fields";

export default async function MembersPage({ searchParams }: PageProps<"/members">) {
  const user = await requireUser();
  const { q, missing } = await searchParams;
  // Strip characters that have a meaning inside a PostgREST filter.
  const search = typeof q === "string" ? q.replace(/[,()%*\\"]/g, "").trim() : "";

  const supabase = await createClient();
  let query = supabase.from("members").select("id, member_no, name, phone").order("name");
  // "M007", "007" and "7" all find member ID 7.
  const id = /^m?0*(\d{1,6})$/i.exec(search)?.[1];
  const byId = id ? `,member_no.eq.${id}` : "";
  if (search) query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%${byId}`);
  if (missing) query = query.or("phone.is.null,phone.eq.");
  const { data: members, error } = await query;
  if (error) throw new Error(error.message);

  const isOwner = user.role === "owner";
  const all = isOwner ? (await supabase.from("members").select("id, name").order("name")).data : null;
  const withoutPhone = isOwner
    ? ((await supabase.from("members").select("id", { count: "exact", head: true }).or("phone.is.null,phone.eq.")).count ?? 0)
    : 0;

  return (
    <>
      <h1 className="text-2xl font-bold">{t.members.title}</h1>
      <form className="flex gap-2">
        <Input name="q" type="search" defaultValue={search} placeholder={t.members.searchHint} />
        <Button type="submit" variant="outline">
          {t.common.search}
        </Button>
      </form>

      {isOwner && (
        <details className="panel">
          <summary className="cursor-pointer py-1 font-medium">{t.members.new}</summary>
          <div className="pt-3">
            <ActionForm action={saveMember.bind(null, null)} submit={t.members.new}>
              <MemberFields others={all ?? []} />
            </ActionForm>
          </div>
        </details>
      )}

      {withoutPhone > 0 && (
        <p className="rounded-2xl bg-amber-100 p-3 text-sm font-medium text-amber-950" data-testid="no-phone">
          {t.members.withoutPhone(withoutPhone)}{" "}
          <Link href={missing ? "/members" : "/members?missing=1"} className="underline">
            {missing ? t.members.showAll : t.members.showThem}
          </Link>
        </p>
      )}

      {members.length === 0 && <p className="text-muted-foreground">{t.members.empty}</p>}
      <ul className="grid gap-2">
        {members.map((member) => (
          <li key={member.id}>
            <Link href={`/members/${member.id}`}>
              <div className="panel flex items-center gap-3">
                <Avatar name={member.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{member.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {[t.members.code(member.member_no), member.phone].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
