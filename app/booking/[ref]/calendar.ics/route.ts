import { whereIs } from "@/lib/format";
import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { bookingByRef } from "@/lib/data";
import { getT } from "@/lib/i18n/server";

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
const utc = (d: Date) => DateTime.fromJSDate(d, { zone: "utc" }).toFormat("yyyyLLdd'T'HHmmss'Z'");
// Lines over 75 octets must be folded.
const fold = (l: string) => {
  const out: string[] = [];
  let cur = "";
  for (const ch of l) {
    if (Buffer.byteLength(cur + ch) > 74) { out.push(cur); cur = " "; }
    cur += ch;
  }
  return [...out, cur].join("\r\n");
};

export async function GET(_: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const user = await currentUser();
  const b = await bookingByRef(ref);
  if (!b || !user || b.customer_id !== user.id) return new NextResponse(null, { status: 404 });
  const t = await getT();
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kilter//Bookings//EN", "BEGIN:VEVENT",
    `UID:${b.ref}@kilter`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(b.starts_at)}`, `DTEND:${utc(b.ends_at)}`,
    `SUMMARY:${esc(t("{service} at {place}", { service: b.service_name, place: b.business }))}`, `LOCATION:${esc(whereIs(b))}`,
    `STATUS:${["cancelled", "declined"].includes(b.status) ? "CANCELLED" : b.status === "pending" ? "TENTATIVE" : "CONFIRMED"}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  return new NextResponse(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="booking-${b.ref}.ics"` },
  });
}
