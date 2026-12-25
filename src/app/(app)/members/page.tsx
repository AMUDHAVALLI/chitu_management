import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { saveMember } from "./actions";
import { MemberFields } from "./member-fields";

export default async function MembersPage({ searchParams }: PageProps<"/members">) {
  const user = await requireUser();
  const { q } = await searchParams;
  // Strip characters that have a meaning inside a PostgREST filter.
  const search = typeof q === "string" ? q.replace(/[,()%*\\"]/g, "").trim() : "";

  const supabase = await createClient();
  let query = supabase.from("members").select("id, name, phone").order("name");
  if (search) query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%`);
  const { data: members, error } = await query;
  if (error) throw new Error(error.message);

  const isOwner = user.role === "owner";
  const all = isOwner ? (await supabase.from("members").select("id, name").order("name")).data : null;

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
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer py-1 font-medium">{t.members.new}</summary>
          <div className="pt-3">
            <ActionForm action={saveMember.bind(null, null)} submit={t.members.new}>
              <MemberFields others={all ?? []} />
            </ActionForm>
          </div>
        </details>
      )}

      {members.length === 0 && <p className="text-muted-foreground">{t.members.empty}</p>}
      <ul className="grid gap-2">
        {members.map((member) => (
          <li key={member.id}>
            <Link href={`/members/${member.id}`}>
              <Card>
                <CardContent className="flex justify-between gap-2">
                  <span className="font-medium">{member.name}</span>
                  <span className="text-muted-foreground">{member.phone}</span>
                </CardContent>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
