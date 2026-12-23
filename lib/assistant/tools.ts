import type Anthropic from "@anthropic-ai/sdk";
import { DateTime } from "luxon";
import { z } from "zod";
import { APPS } from "../apps";
import type { DeskRole } from "../auth";
import { availability, staffFor } from "../booking";
import { bookingsAt } from "../data";
import { db, one, q } from "../db";
import { blockDays, bookAtDesk, changeStatus, checkStep, deskBooking, deskService, dueBack, moveAtDesk, replyTo, report, stranded } from "../desk";
import { FormError } from "../form";
import { clock, dayLong, duration, money, STATUS_LABEL, time, WEEKDAYS } from "../format";
import { english, mark, plural, type T } from "../i18n/core";
import { queueOf, takingNow, turnFor, waitText } from "../queue";
import { isDate } from "../slots";
import type { Business, Service, Staff } from "../types";
import { MAX_DOCUMENTS, saveDocument, searchPassages } from "./passages";

export type Kind = "desk" | "public";
/** `t` is the person's language. Cards and results they read use it. What only the model reads stays in English. */
export type Ctx = { biz: Business; role: DeskRole | null; kind: Kind; t: T };
/** A problem the model should sort out itself. Nobody else sees the words. */
class ToolError extends FormError {}
type Content = string | Anthropic.Beta.BetaSearchResultBlockParam[];

/**
 * `read` runs straight away. A tool with `check` and `run` changes something, so it never runs on the model's word:
 * `check` works out from the database what would happen, a person reads that and confirms, and only then does `run` happen.
 */
type Tool<S extends z.ZodObject = z.ZodObject> = {
  description: string; label: string; schema: S; owner?: boolean;
  read?: (c: Ctx, i: z.infer<S>) => Promise<Content>;
  check?: (c: Ctx, i: z.infer<S>) => Promise<string>;
  run?: (c: Ctx, i: z.infer<S>) => Promise<string>;
};
const tool = <S extends z.ZodObject>(t: Tool<S>) => t as unknown as Tool;

const id = z.uuid();
const day = z.string().refine(isDate, "Use a real date written yyyy-mm-dd").describe("yyyy-mm-dd, in the business's own time");
const start = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).describe("Start time in the business's own time, like 2026-12-24T15:30");

const at = (c: Ctx, local: string) => {
  const d = DateTime.fromISO(local, { zone: c.biz.timezone });
  if (!d.isValid || d.toFormat("yyyy-MM-dd'T'HH:mm") !== local) throw new ToolError("That time doesn't exist. Check the date.");
  return d.toMillis();
};
const when = (c: Ctx, ms: number | Date, t = c.t) => t("{day} at {time}", { day: dayLong(ms, c.biz.timezone, t.lang), time: time(ms, c.biz.timezone) });
const person = async (c: Ctx, staffId: string) => {
  const s = await one<Staff>("select * from staff where id = $1 and business_id = $2", [staffId, c.biz.id]);
  if (!s) throw new ToolError("Nobody on the team has that id. Look it up with get_business.");
  return s;
};
const lines = (rows: unknown[]) => rows.map((r) => JSON.stringify(r)).join("\n");

/** 09:00, 09:15, 09:30 and 11:00 become "09:00-09:30, 11:00". Every quarter hour in a range is a start time. */
export function ranges(starts: number[], zone: string) {
  const out: [number, number][] = [];
  for (const s of starts) {
    const last = out.at(-1);
    if (last && s - last[1] === 15 * 60_000) last[1] = s;
    else out.push([s, s]);
  }
  return out.map(([a, b]) => (a === b ? time(a, zone) : `${time(a, zone)}-${time(b, zone)}`)).join(", ");
}

const search_knowledge = tool({
  description: "Search the documents this business has saved: policies, price notes, aftercare advice, FAQs, supplier and staff notes. Call it whenever the answer could be written down somewhere, before you say you don't know. Use a few plain key words in the language the documents are likely to be in. If nothing useful comes back, try once or twice more with other words.",
  label: mark("Reading your documents"),
  schema: z.strictObject({ query: z.string().min(2).max(300) }),
  read: async (c, { query }) => {
    const found = await searchPassages(await db(), c.biz.id, query, c.kind === "public");
    if (!found.length) {
      const titles = await q<{ title: string }>("select title from documents where business_id = $1 and (public or not $2::boolean) order by title", [c.biz.id, c.kind === "public"]);
      return titles.length ? `No match. The documents on file are: ${titles.map((t) => t.title).join("; ")}` : "No documents have been saved yet.";
    }
    return found.map((f) => ({ type: "search_result" as const, source: `document:${f.document_id}`, title: f.title, content: [{ type: "text" as const, text: f.text }], citations: { enabled: true } }));
  },
});

const get_business = tool({
  description: "The business's details: address, booking rules, opening hours, services with their ids, lengths and prices, and the team with their ids and hours. Call it before anything that needs a service or staff id.",
  label: mark("Checking services and hours"),
  schema: z.strictObject({}),
  read: async (c) => {
    const { biz } = c;
    const desk = c.kind === "desk";
    const [services, staff, hours, links, off] = await Promise.all([
      q<Service>("select * from services where business_id = $1 and (active or $2::boolean) order by sort, name", [biz.id, desk]),
      q<Staff>("select * from staff where business_id = $1 and active order by sort, name", [biz.id]),
      q<{ staff_id: string; weekday: number; start_min: number; end_min: number }>("select h.* from staff_hours h join staff s on s.id = h.staff_id where s.business_id = $1 order by h.weekday, h.start_min", [biz.id]),
      q<{ staff_id: string; service_id: string }>("select x.* from staff_services x join staff s on s.id = x.staff_id where s.business_id = $1", [biz.id]),
      desk ? q<{ staff_id: string; starts_at: Date; ends_at: Date }>("select t.* from time_off t join staff s on s.id = t.staff_id where s.business_id = $1 and t.ends_at > now() order by t.starts_at limit 40", [biz.id]) : [],
    ]);
    return JSON.stringify({
      name: biz.name, kind: APPS[biz.app].trade, about: biz.about, address: `${biz.address}, ${biz.area ? `${biz.area}, ` : ""}${biz.city}, ${biz.country}`, phone: biz.phone,
      sees: biz.audience, customers_can_change_until_hours_before: biz.cancel_hours, shortest_notice_minutes: biz.lead_minutes, online_bookings: biz.auto_confirm ? "confirmed straight away" : "wait for the business to accept",
      ...(desk && { listing: biz.status }),
      services: services.map((s) => ({ id: s.id, name: s.name, description: s.description, takes: duration(s.duration_min, english), price: s.price_cents ? money(s.price_cents, biz.currency) : "free", ...(s.rhythm_weeks && { usually_repeated_every_weeks: s.rhythm_weeks }), ...(!s.active && { hidden: true }), staff_ids: links.filter((l) => l.service_id === s.id && staff.some((p) => p.id === l.staff_id)).map((l) => l.staff_id) })),
      team: staff.map((s) => ({ id: s.id, name: s.name, title: s.title, gender: s.gender ?? "not said",
        hours: Object.fromEntries(WEEKDAYS.map((d, i) => [d, hours.filter((h) => h.staff_id === s.id && h.weekday === i + 1).map((h) => `${clock(h.start_min)}-${clock(h.end_min)}`).join(", ") || "off"])),
        ...(desk && { away: off.filter((o) => o.staff_id === s.id).map((o) => `${dayLong(o.starts_at, biz.timezone, "en")} to ${dayLong(+o.ends_at - 1, biz.timezone, "en")}`) }) })),
    });
  },
});

const find_times = tool({
  description: "Free start times for one service, for up to 14 days from a date. Ranges such as 09:00-10:30 mean every quarter hour from the first to the last is a possible start.",
  label: mark("Looking for free times"),
  schema: z.strictObject({ service_id: id, from: day, days: z.int().min(1).max(14), staff_id: id.optional().describe("Leave out to look at everyone") }),
  read: async (c, i) => {
    const service = await deskService(c.biz, i.service_id);
    if (!service.active) throw new ToolError("That service is hidden, so it can't be booked.");
    const team = await staffFor(await db(), service.id);
    const today = DateTime.now().setZone(c.biz.timezone).toISODate()!;
    const days = await availability(await db(), { biz: c.biz, service, staffId: i.staff_id, from: i.from > today ? i.from : today, days: i.days, leadMin: c.kind === "desk" ? 0 : undefined });
    const out = days.flatMap((d) => team.map((s) => ({ date: d.date, day: dayLong(DateTime.fromISO(d.date).toMillis(), "local", "en"), who: s.name, starts: ranges(d.slots.filter((x) => x.staff.includes(s.id)).map((x) => x.start), c.biz.timezone) })).filter((x) => x.starts));
    return out.length ? lines(out) : "Nothing free in those days.";
  },
});

const list_bookings = tool({
  description: "Bookings between two dates, both included. Phone numbers, emails and customers' notes are left out because they can be private. Where has_note is true, tell the person to open the booking in the diary to read it.",
  label: mark("Looking at the diary"),
  schema: z.strictObject({ from: day, to: day, customer: z.string().max(80).optional().describe("Part of a customer's name"), status: z.enum(["pending", "confirmed", "completed", "cancelled", "declined", "no_show"]).optional() }),
  read: async (c, i) => {
    const zone = c.biz.timezone;
    const all = await bookingsAt(c.biz.id, DateTime.fromISO(i.from, { zone }).toISO()!, DateTime.fromISO(i.to, { zone }).plus({ days: 1 }).toISO()!);
    const hits = all.filter((b) => (!i.status || b.status === i.status) && (!i.customer || b.customer_name.toLowerCase().includes(i.customer.toLowerCase())));
    if (!hits.length) return "No bookings match.";
    const rows = hits.slice(0, 80).map((b) => ({ ref: b.ref, when: DateTime.fromJSDate(b.starts_at, { zone }).toFormat("yyyy-MM-dd HH:mm"), ends: time(b.ends_at, zone), customer: b.customer_name, service: b.service_name, with: b.staff_name, status: STATUS_LABEL[b.status], price: money(b.price_cents, b.currency), ...(b.note && { has_note: true }) }));
    return `${hits.length > 80 ? `The first 80 of ${hits.length}. Use fewer days to see the rest.\n` : ""}${lines(rows)}`;
  },
});

const get_queue = tool({
  description: "Today's walk-in queue: whether tokens are being given out, how many people are waiting and the likely wait for each service. Waits are estimates. People take a token on the public page or at the desk; you can't give one out.",
  label: mark("Looking at the queue"),
  schema: z.strictObject({}),
  read: async (c) => {
    if (!c.biz.walkins) return "This business doesn't take walk-ins.";
    const k = await queueOf(c.biz);
    const services = await q<Service>("select * from services where business_id = $1 and active order by sort, name", [c.biz.id]);
    return JSON.stringify({
      tokens: takingNow(c.biz, k) ? "being given out" : "not being given out right now", waiting: k.waiting.length,
      wait_for_someone_joining_now: services.map((s) => ({ service: s.name, wait: waitText(english, turnFor(k, { serviceId: s.id, minutes: s.duration_min + s.buffer_min, staffId: null, women: false }), c.biz.timezone) })),
      ...(c.kind === "desk" && {
        seen_today: k.done, being_seen: k.serving.map((s) => ({ token: s.number, name: s.name, service: s.service, with: k.servers.find((x) => x.id === s.served_by)?.name })),
        in_line: k.waiting.map((w) => ({ token: w.number, name: w.name, service: w.service, wait: waitText(english, w.turn, c.biz.timezone) })),
      }),
    });
  },
});

const get_report = tool({
  description: "Income, visits, missed visits and cancellations between two dates, both included, by person and by service. Income is the listed price of visits that happened. Only the owner can see it.",
  label: mark("Adding up the numbers"), owner: true,
  schema: z.strictObject({ from: day, to: day }),
  read: async (c, i) => {
    const r = await report(c.biz, i.from, i.to);
    const cash = (n: number) => money(n, c.biz.currency);
    return JSON.stringify({
      total: { ...r.total, income: cash(r.total.income), lost: undefined, lost_to_missed_visits: cash(r.total.lost), booked: undefined, still_to_come: r.total.booked },
      by_person: r.staff.map((s) => ({ ...s, income: cash(s.income) })), by_service: r.services.map((s) => ({ name: s.name, visits: s.visits, income: cash(s.income) })),
    });
  },
});

const list_due_back = tool({
  description: "Customers whose usual gap between visits has passed and who have nothing booked.",
  label: mark("Seeing who is due back"),
  schema: z.strictObject({}),
  read: async (c) => {
    const due = await dueBack(c.biz);
    return due.length ? lines(due.map((d) => ({ name: d.name, service: d.service, last_visit: dayLong(d.last, c.biz.timezone, "en"), was_due: dayLong(d.due, c.biz.timezone, "en") }))) : "Nobody is overdue.";
  },
});

const list_reviews = tool({
  description: "Recent customer reviews with their ids, newest first.",
  label: mark("Reading reviews"),
  schema: z.strictObject({ only_unanswered: z.boolean() }),
  read: async (c, i) => {
    const rows = await q<{ id: string; rating: number; author: string; body: string; reply: string; service: string }>(
      `select r.id, r.rating, r.author, r.body, r.reply, b.service_name as service from reviews r join bookings b on b.id = r.booking_id
       where r.business_id = $1 and r.hidden_reason is null and (not $2::boolean or r.reply = '') order by r.created_at desc limit 25`, [c.biz.id, i.only_unanswered]);
    return rows.length ? lines(rows) : "No reviews match.";
  },
});

const emailed = (c: Ctx, email: string) => ` ${email ? c.t("They'll get an email.") : c.t("They have no email on file, so let them know yourself.")}`;

const book = tool({
  description: "Add a booking for a customer. Find a free time first with find_times.",
  label: mark("Preparing a booking"),
  schema: z.strictObject({ service_id: id, start, staff_id: id.optional().describe("Leave out for anyone who is free"), customer_name: z.string().trim().min(1).max(120), phone: z.string().trim().max(40).optional(), note: z.string().trim().max(1000).optional() }),
  check: async (c, i) => {
    const service = await deskService(c.biz, i.service_id);
    const ms = at(c, i.start);
    const [d] = await availability(await db(), { biz: c.biz, service, staffId: i.staff_id, from: i.start.slice(0, 10), days: 1, leadMin: 0 });
    if (!service.active || !d?.slots.some((s) => s.start === ms)) throw new ToolError("That time isn't free for that service. Use find_times.");
    const { t } = c;
    const who = i.staff_id ? (await person(c, i.staff_id)).name : t("whoever is free");
    return [
      t("Book {customer} for {service} with {who}, {when}, {price}.", { customer: i.customer_name, service: service.name, who, when: when(c, ms), price: service.price_cents ? money(service.price_cents, c.biz.currency) : t("free") }),
      i.phone && t("Phone {phone}.", { phone: i.phone }), i.note && t("Note: {note}", { note: i.note }),
    ].filter(Boolean).join(" ");
  },
  run: async (c, i) => {
    const b = await bookAtDesk(c.biz, { serviceId: i.service_id, staffId: i.staff_id, start: at(c, i.start), name: i.customer_name, phone: i.phone ?? "", note: i.note ?? "" });
    return c.t("Booked. Reference {ref}, {when}.", { ref: b.ref, when: when(c, b.starts_at) });
  },
});

const move_booking = tool({
  description: "Move a booking to another time, or hand it to someone else on the team.",
  label: mark("Preparing a move"),
  schema: z.strictObject({ ref: z.string().max(20), start, staff_id: id.optional().describe("Leave out to keep the same person") }),
  check: async (c, i) => {
    const b = await deskBooking(c.biz, i.ref);
    if (!["pending", "confirmed"].includes(b.status)) throw new ToolError("That booking is closed, so it can't be moved.");
    const ms = at(c, i.start);
    const service = { ...(await deskService(c.biz, b.service_id)), duration_min: (+b.ends_at - +b.starts_at) / 60_000, buffer_min: (+b.busy_until - +b.ends_at) / 60_000 };
    const [d] = await availability(await db(), { biz: c.biz, service, staffId: i.staff_id ?? b.staff_id, from: i.start.slice(0, 10), days: 1, leadMin: 0, exceptBooking: b.id });
    if (!d?.slots.some((s) => s.start === ms)) throw new ToolError("That time isn't free for them. Use find_times.");
    const v = { customer: b.customer_name, service: b.service_name, who: b.staff_name, from: when(c, b.starts_at), to: when(c, ms) };
    const line = i.staff_id && i.staff_id !== b.staff_id
      ? c.t("Move {customer}'s {service} with {who} from {from} to {to} and give it to {other}.", { ...v, other: (await person(c, i.staff_id)).name })
      : c.t("Move {customer}'s {service} with {who} from {from} to {to}.", v);
    return line + emailed(c, b.customer_email);
  },
  run: async (c, i) => { const b = await moveAtDesk(c.biz, i.ref, at(c, i.start), i.staff_id); return c.t("Moved. It's now {when} with {who}.", { when: when(c, b.starts_at), who: b.staff_name }); },
});

const STEP = { confirmed: mark("Accept"), declined: mark("Decline"), completed: mark("Mark as done"), no_show: mark("Mark as missed"), cancelled: mark("Cancel") };
const set_booking_status = tool({
  description: "Accept or decline a request, cancel a coming booking, or mark a past one as completed or no_show.",
  label: mark("Preparing a change"),
  schema: z.strictObject({ ref: z.string().max(20), to: z.enum(["confirmed", "declined", "completed", "no_show", "cancelled"]) }),
  check: async (c, i) => {
    const b = await deskBooking(c.biz, i.ref);
    try { checkStep(b, i.to); } catch { throw new ToolError(`That booking is "${STATUS_LABEL[b.status]}" for ${when(c, b.starts_at, english)}, so that step isn't possible.`); }
    const line = c.t("{step}: {customer}, {service} with {who}, {when}.", { step: c.t(STEP[i.to]), customer: b.customer_name, service: b.service_name, who: b.staff_name, when: when(c, b.starts_at) });
    return line + (["confirmed", "declined", "cancelled"].includes(i.to) ? emailed(c, b.customer_email) : "");
  },
  run: async (c, i) => c.t("Saved. It's now \"{status}\".", { status: c.t(STATUS_LABEL[(await changeStatus(c.biz, i.ref, i.to)).status]) }),
});

const block_time_off = tool({
  description: "Block out whole days for one person on the team, first to last day included. Only the owner can do this.",
  label: mark("Preparing time off"), owner: true,
  schema: z.strictObject({ staff_id: id, first_day: day, last_day: day, reason: z.string().trim().max(80).optional() }),
  check: async (c, i) => {
    const s = await person(c, i.staff_id);
    if (i.last_day < i.first_day) throw new FormError("The last day is before the first.");
    const n = await stranded(c.biz, s.id, i.first_day, i.last_day);
    const { t } = c;
    const d = (x: string) => dayLong(DateTime.fromISO(x, { zone: c.biz.timezone }).toMillis(), c.biz.timezone, t.lang);
    const v = { who: s.name, a: d(i.first_day), b: d(i.last_day) };
    return [
      i.first_day === i.last_day ? t("Block out {who} on {a}.", v) : t("Block out {who} from {a} to {b}.", v), i.reason && t("Reason: {why}", { why: i.reason }),
      n > 0 && plural(t, n, "One booking in that time will still need moving.", "{n} bookings in that time will still need moving."),
    ].filter(Boolean).join(" ");
  },
  run: async (c, i) => { const n = await blockDays(c.biz, i.staff_id, i.first_day, i.last_day, i.reason ?? ""); return !n ? c.t("Blocked out.") : n === 1 ? c.t("Blocked out. One booking in that time still needs moving.") : c.t("Blocked out. {n} bookings in that time still need moving.", { n }); },
});

const reply_to_review = tool({
  description: "Post a public reply to a review, or replace the reply that's there. Everyone can read it, so never mention treatment, health or anything else private, even if the customer did.",
  label: mark("Writing a reply"),
  schema: z.strictObject({ review_id: id, reply: z.string().trim().min(1).max(600) }),
  check: async (c, i) => {
    const r = await one<{ author: string; rating: number }>("select author, rating from reviews where id = $1 and business_id = $2 and hidden_reason is null", [i.review_id, c.biz.id]);
    if (!r) throw new ToolError("That review isn't here. Look it up with list_reviews.");
    return plural(c.t, r.rating, "Reply in public to {author} ({n} star):", "Reply in public to {author} ({n} stars):", { author: r.author }) + ` "${i.reply}"`;
  },
  run: async (c, i) => { await replyTo(c.biz, i.review_id, i.reply); return c.t("Posted."); },
});

const change_service = tool({
  description: "Change a service's price, length or description, or hide it from booking. Bookings already made keep their old price and length. Only the owner can do this.",
  label: mark("Preparing a change"), owner: true,
  schema: z.strictObject({ service_id: id, price: z.number().min(0).max(9_999_999).optional().describe("In the business's currency, whole units: 3500 means PKR 3,500"), minutes: z.int().min(5).max(600).optional(), description: z.string().trim().max(240).optional(), open_for_booking: z.boolean().optional() }),
  check: async (c, i) => {
    const s = await deskService(c.biz, i.service_id);
    const { t } = c;
    const cash = (n: number) => (n ? money(n, c.biz.currency) : t("free"));
    const parts = [
      i.price !== undefined && Math.round(i.price * 100) !== s.price_cents && t("price from {a} to {b}", { a: cash(s.price_cents), b: cash(Math.round(i.price * 100)) }),
      i.minutes !== undefined && i.minutes !== s.duration_min && t("length from {a} to {b}", { a: duration(s.duration_min, t), b: duration(i.minutes, t) }),
      i.description !== undefined && i.description !== s.description && t("description to \"{text}\"", { text: i.description }),
      i.open_for_booking !== undefined && i.open_for_booking !== s.active && (i.open_for_booking ? t("open it for booking") : t("hide it from booking")),
    ].filter(Boolean);
    if (!parts.length) throw new ToolError("It's already set that way.");
    return t("Change {service}: {changes}.", { service: s.name, changes: parts.join(t(", ")) });
  },
  run: async (c, i) => {
    const s = await deskService(c.biz, i.service_id);
    await q("update services set price_cents = $3, duration_min = $4, description = $5, active = $6 where id = $1 and business_id = $2",
      [s.id, c.biz.id, i.price === undefined ? s.price_cents : Math.round(i.price * 100), i.minutes ?? s.duration_min, i.description ?? s.description, i.open_for_booking ?? s.active]);
    return "Saved.";
  },
});

const save_document = tool({
  description: "Save a new document that you can search later, when the person asks you to remember something or to write up a policy. Customers can't see it unless the owner allows that. Only the owner can do this.",
  label: mark("Writing a document"), owner: true,
  schema: z.strictObject({ title: z.string().trim().min(1).max(120), text: z.string().trim().min(1).max(8000) }),
  check: async (c, i) => `${c.t("Save a document called \"{title}\":", { title: i.title })}\n${i.text}`,
  run: async (c, i) => {
    if (!(await saveDocument(await db(), { businessId: c.biz.id, title: i.title, body: i.text, open: false }))) throw new FormError("You can keep {n} documents. Delete one to add another.", { n: MAX_DOCUMENTS });
    return "Saved.";
  },
});

export const TOOLS: Record<Kind, Record<string, Tool>> = {
  desk: { search_knowledge, get_business, find_times, get_queue, list_bookings, get_report, list_due_back, list_reviews, book, move_booking, set_booking_status, block_time_off, reply_to_review, change_service, save_document },
  public: { search_knowledge, get_business, find_times, get_queue },
};

export const definitions = (kind: Kind): Anthropic.Beta.BetaTool[] =>
  Object.entries(TOOLS[kind]).map(([name, t]) => {
    const { $schema: _, ...schema } = z.toJSONSchema(t.schema, { io: "input" });
    return { name, description: t.description, input_schema: schema as Anthropic.Beta.BetaTool.InputSchema, eager_input_streaming: true };
  });
