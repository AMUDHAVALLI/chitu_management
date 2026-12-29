import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Avatar } from "@/components/avatar";
import { requireUser } from "@/lib/auth";
import { formatINR } from "@/lib/calc/money";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";

export default async function GroupsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: groups, error } = await supabase
    .from("groups")
    .select("id, name, chit_value_paise, seat_count, status")
    .order("name");
  if (error) throw new Error(error.message);

  return (
    <>
      <h1 className="text-2xl font-bold">{t.groups.title}</h1>
      {user.role === "owner" && (
        <Link href="/groups/new" className={buttonVariants()}>
          {t.groups.new}
        </Link>
      )}
      {groups.length === 0 && <p className="text-muted-foreground">{t.groups.empty}</p>}
      <ul className="grid gap-2">
        {groups.map((group) => (
          <li key={group.id}>
            <Link href={`/groups/${group.id}`}>
              <div className="panel flex items-center gap-3">
                <Avatar name={group.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{group.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatINR(group.chit_value_paise)}, {t.groups.months(group.seat_count)}
                  </p>
                </div>
                <Badge variant="secondary">{t.groups.status[group.status]}</Badge>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
