import { DateTime } from "luxon";
import { randomInt } from "node:crypto";
import type { Db } from "./db";
import { mark, ToldError } from "./i18n/core";
import { slotsFor, type Busy, type Range } from "./slots";
import type { Booking, Business, Service } from "./types";

export const HORIZON_DAYS = 90;

/** An error whose message is safe to show the person booking. */
export class BookingError extends ToldError {}

export type DaySlots = { date: string; slots: { start: number; staff: string[] }[] };

type Diary = Map<string, { hours: Map<number, Range[]>; busy: Busy[] }>;

/** Working hours and taken times per person. Someone seeing a walk-in is taken until that visit should end, or a few more minutes if it runs over. */
export async function diaries(db: Db, staffIds: string[], from: number, to: number, exceptBooking?: string): Promise<Diary> {
  const out: Diary = new Map(staffIds.map((id) => [id, { hours: new Map(), busy: [] }]));
  if (!staffIds.length) return out;
  const span = [staffIds, new Date(from).toISOString(), new Date(to).toISOString()];
  const [hours, busy] = await Promise.all([
    db.query<{ staff_id: string; weekday: number; start_min: number; end_min: number }>(
      "select staff_id, weekday, start_min, end_min from staff_hours where staff_id::text = any($1::text[]) order by start_min",
      [staffIds],
    ),
    db.query<{ staff_id: string; a: Date; b: Date }>(
      `select staff_id, starts_at as a, busy_until as b from bookings
         where staff_id::text = any($1::text[]) and status in ('pending', 'confirmed', 'completed')
           and starts_at < $3 and busy_until > $2 and ($4::text is null or id::text <> $4)
       union all
       select staff_id, starts_at, ends_at from time_off
         where staff_id::text = any($1::text[]) and starts_at < $3 and ends_at > $2
       union all
       select t.served_by, t.called_at, greatest(t.called_at + make_interval(mins => v.duration_min + v.buffer_min), now() + interval '5 minutes')
         from tokens t join services v on v.id = t.service_id
         where t.served_by::text = any($1::text[]) and t.state = 'serving' and t.called_at > now() - interval '12 hours' and t.called_at < $3`,
      [...span, exceptBooking ?? null],
    ),
  ]);
  for (const h of hours) {
    const m = out.get(h.staff_id)!.hours;
    m.set(h.weekday, [...(m.get(h.weekday) ?? []), { start: h.start_min, end: h.end_min }]);
  }
  for (const b of busy) out.get(b.staff_id)!.busy.push({ from: +b.a, to: +b.b });
  return out;
}

export async function staffFor(db: Db, serviceId: string) {
  return db.query<{ id: string; name: string; title: string; gender: string | null }>(
    `select s.id, s.name, s.title, s.gender from staff s join staff_services x on x.staff_id = s.id
     where x.service_id = $1 and s.active order by s.sort, s.name`,
    [serviceId],
  );
}

export async function availability(
  db: Db,
  o: { biz: Business; service: Service; staffId?: string | null; women?: boolean; from: string; days: number; now?: number; leadMin?: number; exceptBooking?: string },
): Promise<DaySlots[]> {
  const now = o.now ?? Date.now();
  let staff = (await staffFor(db, o.service.id)).filter((s) => !o.women || s.gender === "woman").map((s) => s.id);
  if (o.staffId) staff = staff.filter((id) => id === o.staffId);
  const first = DateTime.fromISO(o.from, { zone: o.biz.timezone });
  const last = DateTime.fromMillis(now, { zone: o.biz.timezone }).plus({ days: HORIZON_DAYS });
  const dates = Array.from({ length: o.days }, (_, i) => first.plus({ days: i })).filter((d) => d <= last);
  if (!dates.length || !staff.length) return dates.map((d) => ({ date: d.toISODate()!, slots: [] }));

  const book = await diaries(db, staff, +dates[0], +dates.at(-1)!.plus({ days: 1 }), o.exceptBooking);
  return dates.map((d) => {
    const byStart = new Map<number, string[]>();
    for (const id of staff) {
      const { hours, busy } = book.get(id)!;
      for (const start of slotsFor({
        date: d.toISODate()!, zone: o.biz.timezone, hours: hours.get(d.weekday) ?? [], busy, now,
        durationMin: o.service.duration_min, bufferMin: o.service.buffer_min, leadMin: o.leadMin ?? o.biz.lead_minutes,
      })) byStart.set(start, [...(byStart.get(start) ?? []), id]);
    }
    return {
      date: d.toISODate()!,
      slots: [...byStart].sort((a, b) => a[0] - b[0]).map(([start, ids]) => ({ start, staff: ids })),
    };
  });
}

/** The next free time at each business within a week, for the listing cards. */
export async function nextFree(db: Db, ids: string[], category?: string, now = Date.now(), women = false): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const rows = await db.query<{ business_id: string; staff_id: string; timezone: string; lead_minutes: number; duration_min: number; buffer_min: number }>(
    `select b.id as business_id, s.id as staff_id, b.timezone, b.lead_minutes, v.duration_min, v.buffer_min
     from businesses b join staff s on s.business_id = b.id and s.active
     join staff_services x on x.staff_id = s.id join services v on v.id = x.service_id and v.active
     where b.id::text = any($1::text[]) and ($2::text is null or v.category = $2) and (not $3::boolean or s.gender = 'woman')`,
    [ids, category ?? null, women],
  );
  const book = await diaries(db, [...new Set(rows.map((r) => r.staff_id))], now, now + 8 * 864e5);
  // For each person only the shortest service matters: if it doesn't fit, nothing longer does.
  const shortest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const cur = shortest.get(r.staff_id);
    if (!cur || r.duration_min + r.buffer_min < cur.duration_min + cur.buffer_min) shortest.set(r.staff_id, r);
  }
  for (const r of shortest.values()) {
    const { hours, busy } = book.get(r.staff_id)!;
    const today = DateTime.fromMillis(now, { zone: r.timezone });
    for (let d = 0; d < 7; d++) {
      const day = today.plus({ days: d });
      const [start] = slotsFor({
        date: day.toISODate()!, zone: r.timezone, hours: hours.get(day.weekday) ?? [], busy, now,
        durationMin: r.duration_min, bufferMin: r.buffer_min, leadMin: r.lead_minutes,
      });
      if (start === undefined) continue;
      if (start < (out.get(r.business_id) ?? Infinity)) out.set(r.business_id, start);
      break;
    }
  }
  return out;
}

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const newRef = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const code = (e: unknown) => (e as { code?: string })?.code;
const TAKEN = mark("Someone just took that time. Pick another one.");

async function offered(db: Db, o: { biz: Business; service: Service; staffId?: string | null; women?: boolean; start: number; leadMin?: number; exceptBooking?: string; now?: number }) {
  const date = DateTime.fromMillis(o.start, { zone: o.biz.timezone }).toISODate();
  if (!date) throw new BookingError("Pick a time.");
  const [day] = await availability(db, { ...o, from: date, days: 1 });
  const slot = day?.slots.find((s) => s.start === o.start);
  if (!slot) throw new BookingError(TAKEN);
  return slot.staff;
}

export async function createBooking(
  db: Db,
  o: {
    biz: Business; service: Service; staffId?: string | null; women?: boolean; start: number; note: string;
    customer: { id: string | null; name: string; email: string; phone: string };
    source: "online" | "desk"; now?: number;
  },
): Promise<Booking> {
  const desk = o.source === "desk";
  if (!desk && o.biz.status !== "live") throw new BookingError("This business isn't taking bookings yet.");
  if (!o.service.active || o.service.business_id !== o.biz.id) throw new BookingError("That service isn't offered any more.");
  const free = await offered(db, { ...o, leadMin: desk ? 0 : undefined });

  // "Anyone" goes to whoever has the lightest day.
  if (free.length > 1) {
    const load = await db.query<{ staff_id: string; n: number }>(
      `select staff_id, count(*)::int as n from bookings where staff_id::text = any($1::text[])
       and status in ('pending', 'confirmed') and starts_at between $2::timestamptz - interval '12 hours' and $2::timestamptz + interval '12 hours'
       group by staff_id`,
      [free, new Date(o.start).toISOString()],
    );
    const n = new Map(load.map((l) => [l.staff_id, l.n]));
    free.sort((a, b) => (n.get(a) ?? 0) - (n.get(b) ?? 0));
  }

  const end = o.start + o.service.duration_min * 60_000;
  for (const staffId of free) {
    try {
      const [row] = await db.query<Booking>(
        `insert into bookings (ref, business_id, service_id, staff_id, customer_id, customer_name, customer_email, customer_phone,
           service_name, starts_at, ends_at, busy_until, price_cents, currency, status, source, note)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning *`,
        [
          newRef(), o.biz.id, o.service.id, staffId, o.customer.id, o.customer.name, o.customer.email, o.customer.phone,
          o.service.name, new Date(o.start).toISOString(), new Date(end).toISOString(),
          new Date(end + o.service.buffer_min * 60_000).toISOString(), o.service.price_cents, o.biz.currency,
          desk || o.biz.auto_confirm ? "confirmed" : "pending", o.source, o.note,
        ],
      );
      return row;
    } catch (e) {
      if (code(e) !== "23P01") throw e; // lost the race for this person; try the next one
    }
  }
  throw new BookingError(TAKEN);
}

/** When a customer can still change their own booking. */
export const changeDeadline = (b: Pick<Booking, "starts_at">, biz: Pick<Business, "cancel_hours">) =>
  +b.starts_at - biz.cancel_hours * 3_600_000;

export function canChange(b: Booking, biz: Pick<Business, "cancel_hours">, now = Date.now()) {
  return (b.status === "pending" || b.status === "confirmed") && now <= changeDeadline(b, biz) && now < +b.starts_at;
}

export async function moveBooking(db: Db, o: { booking: Booking; biz: Business; service: Service; start: number; now?: number; desk?: boolean; staffId?: string | null }) {
  if (o.desk ? !["pending", "confirmed"].includes(o.booking.status) : !canChange(o.booking, o.biz, o.now)) {
    throw o.desk ? new BookingError("This booking is closed, so it can't be moved.") : new BookingError("It's too late to move this online. Call them instead.");
  }
  // Keep the length and price that were agreed, even if the service has changed since.
  const b = o.booking;
  const service: Service = {
    ...o.service,
    duration_min: Math.round((+b.ends_at - +b.starts_at) / 60_000),
    buffer_min: Math.round((+b.busy_until - +b.ends_at) / 60_000),
  };
  // Only the desk can hand a booking to someone else.
  const staffId = (o.desk && o.staffId) || b.staff_id;
  const free = await offered(db, { biz: o.biz, service, staffId, start: o.start, exceptBooking: b.id, now: o.now, leadMin: o.desk ? 0 : undefined });
  if (!free.length) throw new BookingError(TAKEN);
  const end = o.start + service.duration_min * 60_000;
  try {
    const [row] = await db.query<Booking>(
      `update bookings set starts_at = $2, ends_at = $3, busy_until = $4, status = $5, staff_id = $6, reminded_at = null
       where id = $1 and status in ('pending', 'confirmed') returning *`,
      [b.id, new Date(o.start).toISOString(), new Date(end).toISOString(), new Date(end + service.buffer_min * 60_000).toISOString(),
        o.desk || o.biz.auto_confirm ? "confirmed" : "pending", staffId],
    );
    if (!row) throw new BookingError("This booking can't be moved any more.");
    return row;
  } catch (e) {
    if (code(e) === "23P01") throw new BookingError(TAKEN);
    throw e;
  }
}

/** A visit can be reviewed once it's marked done, or once it has ended and nobody marked it otherwise. */
export const canReview = (b: Pick<Booking, "status" | "ends_at">, now = Date.now()) =>
  b.status === "completed" || (b.status === "confirmed" && +b.ends_at < now);

/** What the desk may do next with a booking. */
export const NEXT: Record<string, { to: Booking["status"]; label: string; when?: "past" | "future" }[]> = {
  pending: [{ to: "confirmed", label: mark("Accept") }, { to: "declined", label: mark("Decline") }],
  confirmed: [{ to: "completed", label: mark("Done"), when: "past" }, { to: "no_show", label: mark("No-show"), when: "past" }, { to: "cancelled", label: mark("Cancel"), when: "future" }],
};
export const nextSteps = (b: Pick<Booking, "status" | "starts_at">, now = Date.now()) =>
  (NEXT[b.status] ?? []).filter((n) => !n.when || (n.when === "past") === +b.starts_at <= now);
