import { gzipSync } from "node:zlib";
import { requireOwner } from "@/lib/auth";
import { todayIST } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  await requireOwner();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_backup");
  if (error) return new Response("Backup failed", { status: 500 });

  return new Response(new Uint8Array(gzipSync(JSON.stringify(data))), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="chitu-backup-${todayIST()}.json.gz"`,
      "Cache-Control": "private, no-store",
    },
  });
}
