import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { requireOwner } from "@/lib/auth";
import { todayIST } from "@/lib/dates";
import { loadReport } from "@/lib/reports-out/load";
import { toPdf } from "@/lib/reports-out/pdf";
import { toXlsx } from "@/lib/reports-out/xlsx";

const TYPES = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export async function GET(request: NextRequest, context: RouteContext<"/api/reports/[kind]">) {
  await requireOwner();
  const { kind } = await context.params;
  const query = request.nextUrl.searchParams;
  const format = query.get("format") === "xlsx" ? "xlsx" : "pdf";

  const report = await loadReport(kind, query);
  if (!report) notFound();
  const file = format === "xlsx" ? await toXlsx(report) : await toPdf(report);

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${kind}-${todayIST()}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
