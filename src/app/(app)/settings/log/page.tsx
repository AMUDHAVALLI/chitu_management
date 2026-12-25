import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";

const PAGE = 50;

const show = (value: unknown) => (value === null || value === undefined ? "-" : String(value));

export default async function LogPage({ searchParams }: PageProps<"/settings/log">) {
  await requireOwner();
  const { before } = await searchParams;
  const supabase = await createClient();

  let query = supabase.from("change_log").select("*").order("id", { ascending: false }).limit(PAGE);
  if (typeof before === "string" && /^\d+$/.test(before)) query = query.lt("id", Number(before));
  const [{ data: entries, error }, users] = await Promise.all([
    query,
    supabase.from("profiles").select("id, name"),
  ]);
  if (error) throw new Error(error.message);
  const names = new Map(users.data?.map((u) => [u.id, u.name]));

  return (
    <>
      <h1 className="text-2xl font-bold">{t.log.title}</h1>
      {entries.length === 0 && <p className="text-muted-foreground">{t.log.empty}</p>}
      <ul className="grid gap-2">
        {entries.map((entry) => {
          const before = (entry.old_value ?? {}) as Record<string, unknown>;
          const after = (entry.new_value ?? {}) as Record<string, unknown>;
          const changed = Object.keys({ ...before, ...after }).filter(
            (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
          );
          return (
            <li key={entry.id} className="rounded-lg border p-3 text-sm break-words">
              <p className="font-medium">
                {formatDateTime(entry.at)}, {names.get(entry.user_id ?? "") ?? t.log.system}: {entry.action}{" "}
                {entry.table_name}
              </p>
              {entry.reason && (
                <p>
                  {t.money.reason}: {entry.reason}
                </p>
              )}
              <details>
                <summary className="cursor-pointer underline">{entry.record_id.slice(0, 8)}</summary>
                {changed.map((key) => (
                  <p key={key}>
                    {key}: {entry.old_value ? `${show(before[key])} → ` : ""}
                    {show(after[key])}
                  </p>
                ))}
              </details>
            </li>
          );
        })}
      </ul>
      {entries.length === PAGE && (
        <Link href={`/settings/log?before=${entries[PAGE - 1].id}`} className="underline">
          {t.log.older}
        </Link>
      )}
    </>
  );
}
