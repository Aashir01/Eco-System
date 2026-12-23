import { DateTime } from "luxon";
import { NextResponse, type NextRequest } from "next/server";
import { currentUser, deskRole } from "@/lib/auth";
import { availability } from "@/lib/booking";
import { bookingByRef } from "@/lib/data";
import { db, one } from "@/lib/db";
import { isUuid } from "@/lib/form";
import { isDate } from "@/lib/slots";
import type { Business, Service } from "@/lib/types";

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const [id, staff, from, ref] = ["service", "staff", "from", "move"].map((k) => p.get(k));
  const bad = (status: number) => NextResponse.json({ days: [] }, { status });
  if (!isUuid(id) || (staff && !isUuid(staff)) || (from && !isDate(from))) return bad(400);

  let service = await one<Service>("select * from services where id = $1", [id]);
  const biz = service && (await one<Business>("select * from businesses where id = $1", [service.business_id]));
  if (!service || !biz) return bad(404);

  const user = await currentUser();
  const runs = !!(await deskRole(user, biz));
  if (biz.status !== "live" && !runs) return bad(404);

  // Moving a booking: its own time counts as free, for its customer or the desk, at its agreed length.
  const desk = !!p.get("desk") && runs;
  const moving = ref ? await bookingByRef(ref) : undefined;
  const own = moving && user && moving.service_id === id && (moving.customer_id === user.id || (desk && moving.business_id === biz.id)) ? moving : undefined;
  if (own) service = { ...service, duration_min: Math.round((+own.ends_at - +own.starts_at) / 60_000), buffer_min: Math.round((+own.busy_until - +own.ends_at) / 60_000) };
  else if (!service.active) return bad(404);

  const today = DateTime.now().setZone(biz.timezone).toISODate()!;
  const days = await availability(await db(), {
    biz, service, staffId: own ? (desk && staff) || own.staff_id : staff, from: from && from > today ? from : today, days: 7, women: p.get("women") === "1",
    leadMin: desk ? 0 : undefined, exceptBooking: own?.id,
  });
  return NextResponse.json({ days: days.map((d) => ({ date: d.date, slots: d.slots.map((s) => s.start) })) }, { headers: { "Cache-Control": "no-store" } });
}
