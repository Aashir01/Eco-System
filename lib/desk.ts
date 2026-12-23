import "server-only";
import { DateTime } from "luxon";
import { createBooking, moveBooking, nextSteps } from "./booking";
import { bookingByRef, type BookingView } from "./data";
import { db, one, q } from "./db";
import { FormError, isUuid } from "./form";
import { mark } from "./i18n/core";
import { tFor } from "./i18n/server";
import { mail, messages } from "./mail";
import type { Business, Service, Status } from "./types";

/** What the desk can do. The forms and the assistant both go through here, so the same checks apply to each. */

const CHANGED = mark("That booking has changed. Refresh and look again.");

export async function deskBooking(biz: Business, ref: string): Promise<BookingView> {
  const b = await bookingByRef(ref);
  if (!b || b.business_id !== biz.id) throw new FormError("That booking isn't in this diary.");
  return b;
}

export async function deskService(biz: Business, id: unknown): Promise<Service> {
  const service = isUuid(id) && (await one<Service>("select * from services where id = $1 and business_id = $2", [id, biz.id]));
  if (!service) throw new FormError("Pick a service first.");
  return service;
}

export function checkStep(b: BookingView, to: Status) {
  if (!nextSteps(b).some((n) => n.to === to)) throw new FormError(CHANGED);
}

export async function changeStatus(biz: Business, ref: string, to: Status) {
  const b = await deskBooking(biz, ref);
  checkStep(b, to);
  if (!(await one("update bookings set status = $2 where id = $1 and status = $3 returning id", [b.id, to, b.status]))) throw new FormError(CHANGED);
  const view = (await bookingByRef(b.ref))!;
  const m = messages.status(view, tFor(view.customer_lang));
  if (m) await mail(view.customer_email, m.subject, m.body);
  return view;
}

export async function moveAtDesk(biz: Business, ref: string, start: number, staffId?: string | null) {
  const b = await deskBooking(biz, ref);
  await moveBooking(await db(), { booking: b, biz, service: await deskService(biz, b.service_id), start, staffId, desk: true });
  const view = (await bookingByRef(b.ref))!;
  const m = messages.moved(view, tFor(view.customer_lang));
  await mail(view.customer_email, m.subject, m.body);
  return view;
}

export async function bookAtDesk(biz: Business, o: { serviceId: unknown; staffId?: string | null; women?: boolean; start: number; name: string; phone: string; note: string }) {
  return createBooking(await db(), {
    biz, service: await deskService(biz, o.serviceId), staffId: o.staffId, women: o.women, start: o.start, source: "desk", note: o.note,
    customer: { id: null, name: o.name, email: "", phone: o.phone },
  });
}

/** Whole days off, first to last inclusive. Says how many bookings are left stranded. */
export async function blockDays(biz: Business, staffId: string, first: string, last: string, reason: string) {
  const from = DateTime.fromISO(first, { zone: biz.timezone }).startOf("day");
  const to = DateTime.fromISO(last, { zone: biz.timezone });
  if (!from.isValid || !to.isValid) throw new FormError("Pick both dates.");
  if (to < from) throw new FormError("The last day is before the first.");
  const until = to.plus({ days: 1 }).startOf("day");
  const row = isUuid(staffId) && (await one(
    "insert into time_off (staff_id, starts_at, ends_at, reason) select id, $3, $4, $5 from staff where id = $1 and business_id = $2 returning id",
    [staffId, biz.id, from.toISO(), until.toISO(), reason],
  ));
  if (!row) throw new FormError("That person is gone from the team.");
  return stranded(biz, staffId, first, last);
}

export async function stranded(biz: Business, staffId: string, first: string, last: string) {
  const span = [DateTime.fromISO(first, { zone: biz.timezone }).startOf("day").toISO(), DateTime.fromISO(last, { zone: biz.timezone }).plus({ days: 1 }).startOf("day").toISO()];
  return (await one<{ n: number }>(
    "select count(*)::int as n from bookings where staff_id = $1 and business_id = $4 and status in ('pending', 'confirmed') and starts_at < $3 and ends_at > $2",
    [staffId, ...span, biz.id],
  ))!.n;
}

export async function replyTo(biz: Business, reviewId: string, reply: string) {
  const row = isUuid(reviewId) && (await one("update reviews set reply = $3 where id = $1 and business_id = $2 returning id", [reviewId, biz.id, reply]));
  if (!row) throw new FormError("That review is gone.");
}

export type Report = {
  total: { visits: number; income: number; missed: number; lost: number; cancelled: number; booked: number; online: number; walkins: number };
  staff: { name: string; visits: number; income: number; missed: number }[];
  services: { name: string; visits: number; income: number }[];
};

// A visit nobody marked still counts as done once it's over, the same rule reviews use.
const DONE = "(k.status = 'completed' or (k.status = 'confirmed' and k.ends_at < now()))";

/** `from` and `to` are local dates, both included, and count visits by the day they happened. */
export async function report(biz: Business, from: string, to: string): Promise<Report> {
  const span = [biz.id, DateTime.fromISO(from, { zone: biz.timezone }).startOf("day").toISO(), DateTime.fromISO(to, { zone: biz.timezone }).plus({ days: 1 }).startOf("day").toISO()];
  const where = "where k.business_id = $1 and k.starts_at >= $2 and k.starts_at < $3";
  const sums = `count(*) filter (where ${DONE})::int as visits, coalesce(sum(k.price_cents) filter (where ${DONE}), 0)::float8 as income, count(*) filter (where k.status = 'no_show')::int as missed`;
  const [total, staff, services] = await Promise.all([
    one<Report["total"]>(
      `select ${sums}, coalesce(sum(k.price_cents) filter (where k.status = 'no_show'), 0)::float8 as lost,
         count(*) filter (where k.status in ('cancelled', 'declined'))::int as cancelled,
         count(*) filter (where k.status in ('pending', 'confirmed') and k.ends_at >= now())::int as booked,
         count(*) filter (where k.source = 'online')::int as online, count(*) filter (where k.source = 'walkin')::int as walkins from bookings k ${where}`, span),
    q<Report["staff"][number]>(`select s.name, ${sums} from bookings k join staff s on s.id = k.staff_id ${where} group by s.id, s.name order by income desc, s.name`, span),
    q<Report["services"][number]>(`select k.service_name as name, ${sums} from bookings k ${where} group by k.service_name having count(*) filter (where ${DONE}) > 0 order by income desc, name limit 20`, span),
  ]);
  return { total: total!, staff, services };
}

export type Due = { name: string; service: string; last: Date; due: Date };

/** Account holders whose last visit for a repeating service has run past its usual gap, with nothing booked. */
export const dueBack = (biz: Business, limit = 30) =>
  q<Due>(
    `select * from (
       select distinct on (k.customer_id, k.service_id) k.customer_name as name, v.name as service, k.starts_at as last,
         k.starts_at + make_interval(weeks => v.rhythm_weeks) as due, k.customer_id
       from bookings k join services v on v.id = k.service_id
       where k.business_id = $1 and k.customer_id is not null and v.rhythm_weeks is not null and v.active and ${DONE}
       order by k.customer_id, k.service_id, k.starts_at desc) d
     where due < now() and not exists (select 1 from bookings n where n.business_id = $1 and n.customer_id = d.customer_id and n.starts_at > now() and n.status in ('pending', 'confirmed'))
     order by due limit $2`, [biz.id, limit]);
