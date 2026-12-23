import { DateTime } from "luxon";
import { requireBusiness } from "@/lib/auth";
import { bookingsAt } from "@/lib/data";
import { STATUS_LABEL } from "@/lib/format";
import { csvCell, reportSpan } from "@/lib/span";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const p = new URL(req.url).searchParams;
  const { from, to } = reportSpan({ from: p.get("from"), to: p.get("to") }, biz.timezone);
  const zone = biz.timezone;
  const rows = await bookingsAt(biz.id, DateTime.fromISO(from, { zone }).toISO()!, DateTime.fromISO(to, { zone }).plus({ days: 1 }).toISO()!);
  const lines = [
    ["Date", "Time", "Customer", "Phone", "Service", "With", `Price (${biz.currency})`, "Status", "Booked", "Reference"],
    ...rows.map((b) => {
      const at = DateTime.fromJSDate(b.starts_at, { zone });
      return [at.toISODate()!, at.toFormat("HH:mm"), b.customer_name, b.customer_phone, b.service_name, b.staff_name, b.price_cents / 100, STATUS_LABEL[b.status], b.source === "online" ? "Online" : "At the desk", b.ref];
    }),
  ];
  // The mark at the start makes Excel read names in Urdu correctly.
  return new Response("\ufeff" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${slug}-${from}-to-${to}.csv"`, "Cache-Control": "no-store" },
  });
}
