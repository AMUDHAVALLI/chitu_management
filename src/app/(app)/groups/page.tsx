import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
              <Card>
                <CardContent className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{group.name}</p>
                    <p className="text-muted-foreground">
                      {formatINR(group.chit_value_paise)}, {t.groups.months(group.seat_count)}
                    </p>
                  </div>
                  <Badge variant="secondary">{t.groups.status[group.status]}</Badge>
                </CardContent>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
