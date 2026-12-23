import "server-only";
import { DateTime } from "luxon";
import { diaries, newRef } from "./booking";
import { db, one, q, type Query } from "./db";
import { FormError, isUuid } from "./form";
import { duration, time } from "./format";
import { mark, type T } from "./i18n/core";
import { canTake, gapsIn, line, type Chair, type InLine, type Turn } from "./line";
import type { Business } from "./types";

export type TokenState = "waiting" | "serving" | "done" | "missed" | "left";
export type Token = {
  id: string; business_id: string; number: number; service_id: string; service: string; minutes: number; staff_id: string | null; women: boolean; customer_id: string | null;
  name: string; phone: string; state: TokenState; served_by: string | null; booking_id: string | null; created_at: Date; called_at: Date | null; finished_at: Date | null; today: boolean;
};
export type Server = Chair & { name: string; on: boolean };
export type Queue = { servers: Server[]; waiting: (Token & { turn: Turn | null })[]; serving: Token[]; missed: Token[]; done: number; opens: number | null; paused: boolean };

const TOKEN = `select t.*, v.name as service, (v.duration_min + v.buffer_min)::int as minutes, t.day = (now() at time zone b.timezone)::date as today
  from tokens t join services v on v.id = t.service_id join businesses b on b.id = t.business_id`;
const EARLY = 2 * 3_600_000; // people can take a token this long before the doors open

export const localDay = (biz: Business) => DateTime.now().setZone(biz.timezone).toISODate()!;
const lineOf = (t: Token): InLine => ({ id: t.id, service: t.service_id, minutes: t.minutes, staff: t.staff_id, women: t.women });

/** Everything about today's queue, worked out from the diary each time so it follows bookings, breaks and time off. */
export async function queueOf(biz: Business): Promise<Queue> {
  const now = Date.now();
  const day = DateTime.now().setZone(biz.timezone).startOf("day");
  const [tokens, staff, links] = await Promise.all([
    q<Token>(`${TOKEN} where t.business_id = $1 and t.day = $2 order by t.number`, [biz.id, day.toISODate()]),
    q<{ id: string; name: string; gender: string | null }>("select id, name, gender from staff where business_id = $1 and active order by sort, name", [biz.id]),
    q<{ staff_id: string; service_id: string }>("select x.* from staff_services x join staff s on s.id = x.staff_id join services v on v.id = x.service_id where s.business_id = $1 and v.active", [biz.id]),
  ]);
  const books = await diaries(await db(), staff.map((s) => s.id), +day, +day.plus({ days: 1 }));
  const at = (min: number) => (min >= 1440 ? +day.plus({ days: 1 }) : +day.set({ hour: Math.floor(min / 60), minute: min % 60 }));
  const starts: number[] = [];
  const servers = staff.map((s): Server => {
    const { hours, busy } = books.get(s.id)!;
    const shifts = (hours.get(day.weekday) ?? []).map((h) => ({ from: at(h.start), to: at(h.end) })).filter((h) => h.to > now);
    // A whole day off hides the shift. Bookings don't.
    const gaps = gapsIn(shifts, busy, now);
    if (gaps.length) starts.push(shifts[0].from);
    return { id: s.id, name: s.name, woman: s.gender === "woman", services: links.filter((l) => l.staff_id === s.id).map((l) => l.service_id), gaps, on: shifts.some((h) => h.from <= now) };
  });
  const waiting = tokens.filter((t) => t.state === "waiting");
  const turns = line(servers, waiting.map(lineOf));
  return {
    servers, waiting: waiting.map((t) => ({ ...t, turn: turns.get(t.id) ?? null })), serving: tokens.filter((t) => t.state === "serving"), missed: tokens.filter((t) => t.state === "missed"),
    done: tokens.filter((t) => t.state === "done").length, opens: starts.length ? Math.min(...starts) : null, paused: await pausedToday(biz),
  };
}

const pausedToday = async (biz: Business) => !!(await one("select 1 from businesses where id = $1 and walkins_paused_on = $2", [biz.id, localDay(biz)]));

/** Whether customers can take a token on their phone right now. */
export const takingNow = (biz: Business, k: Queue) => biz.walkins && biz.status === "live" && !k.paused && k.opens !== null && k.opens - Date.now() <= EARLY;

export type Wish = { serviceId: string; minutes: number; staffId: string | null; women: boolean };
/** When someone joining now would be seen. */
export const turnFor = (k: Queue, w: Wish) =>
  line(k.servers, [...k.waiting.map(lineOf), { id: "new", service: w.serviceId, minutes: w.minutes, staff: w.staffId, women: w.women }]).get("new") ?? null;

/** How many people are really in front: those waiting ahead whose turn comes before yours. */
export function aheadOf(k: Queue, id: string) {
  const me = k.waiting.find((w) => w.id === id);
  return k.waiting.filter((w) => w.id !== id && (me?.turn && w.turn ? w.turn.at < me.turn.at || (w.turn.at === me.turn.at && w.number < me.number) : w.number < (me?.number ?? 0))).length;
}

/** "about 25 min, around 15:40". A guess shouldn't look exact, so it goes in steps of five. */
export function waitText(t: T, turn: Turn | null, zone: string) {
  if (!turn) return t("They may not get to you today");
  const min = Math.ceil((turn.at - Date.now()) / 300_000) * 5;
  if (min <= 5) return t("under 5 min");
  const clock = Math.round(turn.at / 300_000) * 300_000;
  return t("about {wait}, around {time}", { wait: duration(min, t), time: time(clock, zone) });
}

const digits = (s: string) => s.replace(/\D/g, "").slice(-10);

/** Queue changes for one business happen one at a time, so two desks can't call the same person or hand out one number twice. */
const locked = async <R>(biz: Business, fn: (q: Query) => Promise<R>) =>
  (await db()).tx(async (tx) => {
    await tx("select id from businesses where id = $1 for update", [biz.id]);
    return fn(tx);
  });

export async function takeToken(biz: Business, o: { serviceId: unknown; staffId: string | null; women: boolean; name: string; phone: string; customerId: string | null; source: "online" | "desk" }): Promise<{ id: string; number: number }> {
  const service = isUuid(o.serviceId) && (await one<{ id: string; minutes: number }>("select id, (duration_min + buffer_min)::int as minutes from services where id = $1 and business_id = $2 and active", [o.serviceId, biz.id]));
  if (!service) throw new FormError("Pick a service first.");
  if (!biz.walkins) throw new FormError("They don't take walk-ins.");
  const k = await queueOf(biz);
  if (!k.servers.some((s) => canTake(s, { service: service.id, staff: o.staffId, women: o.women }))) throw new FormError("Nobody on the team can do that. Pick someone else.");
  if (o.source === "online") {
    if (!takingNow(biz, k)) throw new FormError("They aren't giving out tokens right now.");
    if (!turnFor(k, { serviceId: service.id, minutes: service.minutes, staffId: o.staffId, women: o.women })) throw new FormError("There's no room left for that today. Book a time instead.");
  }
  return locked(biz, async (tx) => {
    const day = localDay(biz);
    if (o.source === "online") {
      const open = await tx<{ customer_id: string | null; phone: string }>("select customer_id, phone from tokens where business_id = $1 and day = $2 and state in ('waiting', 'serving')", [biz.id, day]);
      if (open.some((x) => (o.customerId && x.customer_id === o.customerId) || (x.phone && digits(x.phone) === digits(o.phone)))) throw new FormError("There's already a token for you today.");
    }
    const [row] = await tx<{ id: string; number: number }>(
      `insert into tokens (business_id, day, number, service_id, staff_id, women, customer_id, name, phone, source)
       select $1, $2::date, coalesce(max(number), 0) + 1, $3, $4, $5, $6, $7, $8, $9 from tokens where business_id = $1 and day = $2::date returning id, number`,
      [biz.id, day, service.id, o.staffId, o.women, o.customerId, o.name, o.phone, o.source]);
    return row;
  });
}

const GONE = mark("The queue has moved on. Look again.");

async function complete(tx: Query, biz: Business, id: string) {
  const [t] = await tx<{ id: string; served_by: string | null }>(
    "update tokens set state = 'done', finished_at = now() where id = $1 and business_id = $2 and state = 'serving' returning id, served_by", [id, biz.id]);
  if (!t) throw new FormError(GONE);
  if (!t.served_by) return;
  const [visit] = await tx<{ id: string }>(
    `insert into bookings (ref, business_id, service_id, staff_id, customer_id, customer_name, customer_email, customer_phone, service_name,
       starts_at, ends_at, busy_until, price_cents, currency, status, source)
     select $2, t.business_id, t.service_id, t.served_by, t.customer_id, t.name, coalesce(u.email, ''), t.phone, v.name,
       t.called_at, greatest(now(), t.called_at + interval '1 minute'), greatest(now(), t.called_at + interval '1 minute'), v.price_cents, b.currency, 'completed', 'walkin'
     from tokens t join services v on v.id = t.service_id join businesses b on b.id = t.business_id left join users u on u.id = t.customer_id where t.id = $1 returning id`, [id, newRef()]);
  await tx("update tokens set booking_id = $2 where id = $1", [id, visit.id]);
}

async function call(tx: Query, biz: Business, staffId: string, tokenId?: string) {
  const [s] = await tx<{ id: string; gender: string | null }>("select id, gender from staff where id = $1 and business_id = $2 and active", [staffId, biz.id]);
  if (!s) throw new FormError("That person is gone from the team.");
  const day = localDay(biz);
  if ((await tx("select 1 from tokens where served_by = $1 and day = $2 and state = 'serving'", [staffId, day])).length) throw new FormError("Finish with the person they're seeing first.");
  const [next] = await tx<{ id: string }>(
    `update tokens set state = 'serving', served_by = $1, called_at = now() where id = (
       select t.id from tokens t join staff_services x on x.service_id = t.service_id and x.staff_id = $1
       where t.business_id = $2 and t.day = $3 and t.state = 'waiting' and (t.staff_id is null or t.staff_id = $1) and (not t.women or $4::boolean) and ($5::text is null or t.id::text = $5)
       order by t.number limit 1) returning id`, [staffId, biz.id, day, s.gender === "woman", tokenId ?? null]);
  return !!next;
}

export const callNext = (biz: Business, staffId: string, tokenId?: string) =>
  locked(biz, async (tx) => {
    if (!isUuid(staffId) || (tokenId && !isUuid(tokenId))) throw new FormError(GONE);
    if (!(await call(tx, biz, staffId, tokenId))) throw tokenId ? new FormError(GONE) : new FormError("Nobody in the queue is waiting for them.");
  });

/** Finishes one and, if asked, calls the next. An empty queue isn't an error here. */
export const finish = (biz: Business, id: string, andNext: boolean) =>
  locked(biz, async (tx) => {
    if (!isUuid(id)) throw new FormError(GONE);
    const [t] = await tx<{ served_by: string | null }>("select served_by from tokens where id = $1 and business_id = $2 and state = 'serving'", [id, biz.id]);
    await complete(tx, biz, id);
    if (andNext && t.served_by) await call(tx, biz, t.served_by);
  });

const FROM: Record<"missed" | "waiting" | "left", TokenState[]> = { missed: ["waiting", "serving"], waiting: ["serving", "missed"], left: ["waiting", "serving"] };
/** Someone who comes back keeps their number, so they're called next. */
export async function setToken(bizId: string, id: string, to: "missed" | "waiting" | "left") {
  const row = isUuid(id) && (await one(
    `update tokens t set state = $3, served_by = null, called_at = null, finished_at = case when $3 = 'waiting' then null else now() end from businesses b
     where t.id = $1 and b.id = t.business_id and t.business_id = $2 and t.day = (now() at time zone b.timezone)::date and t.state = any($4::text[]) returning t.id`, [id, bizId, to, FROM[to]]));
  if (!row) throw new FormError(GONE);
}

export const setPaused = (biz: Business, on: boolean) => q("update businesses set walkins_paused_on = $2 where id = $1", [biz.id, on ? localDay(biz) : null]);
export const waitingCount = async (biz: Business) => (await one<{ n: number }>("select count(*)::int as n from tokens where business_id = $1 and day = $2 and state = 'waiting'", [biz.id, localDay(biz)]))!.n;

export const tokenById = (id: string) => (isUuid(id) ? one<Token>(`${TOKEN} where t.id = $1`, [id]) : undefined);
export const openTokenOf = (biz: Business, userId: string) => one<{ id: string }>("select id from tokens where business_id = $1 and day = $2 and customer_id = $3 and state in ('waiting', 'serving') limit 1", [biz.id, localDay(biz), userId]);
export const openTokensOf = (userId: string) =>
  q<{ id: string; number: number; business: string; state: TokenState }>(
    "select t.id, t.number, b.name as business, t.state from tokens t join businesses b on b.id = t.business_id where t.customer_id = $1 and t.state in ('waiting', 'serving') and t.day = (now() at time zone b.timezone)::date order by t.created_at", [userId]);
