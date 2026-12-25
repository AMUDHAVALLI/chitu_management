import { requireOwner } from "@/lib/auth";
import { fetchAll } from "@/lib/fetch-all";
import { t } from "@/lib/i18n/en";
import { createClient } from "@/lib/supabase/server";
import { Importer } from "./importer";

export default async function ImportPage() {
  await requireOwner();
  const supabase = await createClient();
  const members = await fetchAll((a, b) => supabase.from("members").select("id, name").order("name").order("id").range(a, b));
  return (
    <>
      <h1 className="text-2xl font-bold">{t.import.title}</h1>
      <p>{t.import.note}</p>
      <Importer initialMembers={members} />
    </>
  );
}
