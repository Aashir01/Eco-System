import { DateTime } from "luxon";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { ask, decide, itemsOf, openChat, usedThisMonth, type CardView, type Event } from "@/lib/assistant/chat";
import { searchPassages, split } from "@/lib/assistant/passages";
import { definitions, ranges, type Ctx } from "@/lib/assistant/tools";
import { migrate, openPglite, type Db } from "@/lib/db";
import { english } from "@/lib/i18n/core";
import { seed } from "@/lib/seed";
import type { Booking, Business, Service, Staff } from "@/lib/types";
import { fakeClaude, results, type Body, type Reply } from "./fake-claude";

vi.mock("next/server", () => ({ after: () => {} })); // nothing sends mail here

let db: Db, biz: Business, other: Business, owner: string, service: Service, staff: Staff, api: Awaited<ReturnType<typeof fakeClaude>>;
let script: (b: Body) => Reply = () => ({ text: "Hi" });
let desk: Ctx;

beforeAll(async () => {
  db = await openPglite();
  await migrate(db);
  await seed(db);
  (globalThis as { __kilterDb?: Promise<Db> }).__kilterDb = Promise.resolve(db);
  api = await fakeClaude((b) => script(b));
  process.env.ANTHROPIC_BASE_URL = api.url;
  process.env.ANTHROPIC_API_KEY = "test";
  [biz] = await db.query<Business>("select * from businesses where slug = 'bright-street-dental'");
  [other] = await db.query<Business>("select * from businesses where slug = 'olive-and-oak-hair'");
  owner = biz.owner_id;
  desk = { biz, role: "owner", kind: "desk", t: english };
  [service] = await db.query<Service>("select * from services where business_id = $1 order by sort limit 1", [biz.id]);
  [staff] = await db.query<Staff>("select * from staff where business_id = $1 order by sort limit 1", [biz.id]);
});
afterAll(async () => { await api.close(); await db.close(); });
beforeEach(() => db.query("delete from assistant_usage"));

async function say(text: string, c = desk, chatId?: string, userId: string | null = owner) {
  const chat = await openChat(c, { chatId, userId, text });
  const events: Event[] = [];
  await (await ask(c, chat, text))((e) => events.push(e));
  return { chat, events, cards: events.flatMap((e) => (e.t === "card" ? [e.card] : [])), text: events.flatMap((e) => (e.t === "text" ? [e.d] : [])).join("") };
}
const answer = async (chat: Awaited<ReturnType<typeof openChat>>, card: CardView, yes: boolean, c = desk) => {
  const r = await decide(c, chat, card.id, yes, owner);
  const events: Event[] = [];
  await r.next?.((e) => events.push(e));
  return { ...r, text: events.flatMap((e) => (e.t === "text" ? [e.d] : [])).join("") };
};
/** Proposes these tool calls first, then answers with the results it was given. */
const propose = (...tools: Reply["tools"] & object) => { script = (b) => (results(b).length ? { text: results(b).map((r) => (r.is_error ? "ERR " : "") + (typeof r.content === "string" ? r.content : r.content.map((x: any) => `${x.title}: ${x.content[0].text}`).join("|"))).join("\n") } : { tools }); };
/** The first free quarter hour for this person at 08:00 on a day with no diary entries. */
const freeDay = () => { let d = DateTime.now().setZone(biz.timezone).plus({ days: 20 }).startOf("day"); while (d.weekday !== 1) d = d.plus({ days: 1 }); return d; };

test("documents split into passages that keep their heading", () => {
  const p = split("Parking\n\nBehind the building.\n\nPayment\n\n" + "We take cash. ".repeat(120));
  expect(p[0]).toBe("Parking\nBehind the building.");
  expect(p.slice(1).every((x) => x.startsWith("Payment") && x.length < 1000)).toBe(true);
  expect(split("x".repeat(5000)).join("")).toHaveLength(5000);
  expect(split("  \n\n ")).toEqual([]);
});

test("search copes with other forms, typos and Urdu, and stays inside one business", async () => {
  const top = async (s: string, b = biz, open = false) => (await searchPassages(db, b.id, s, open))[0]?.text ?? "";
  expect(await top("missing an appointment deposit")).toContain("two missed visits");
  expect(await top("wher can I park")).toContain("behind the building");
  expect(await top("instalmnts monthly paymnts")).toContain("three monthly payments");
  expect(await top("بچے کھانا")).toContain("ہلکا کھانا");
  expect(await top("crowns lab")).toContain("six working days");
  expect(await top("crowns lab", biz, true)).not.toContain("six working days"); // that one is for the team only
  expect(await top("crowns lab parking", other)).toBe("");
  expect(await searchPassages(db, biz.id, "'); drop table users; -- & | !", false)).toEqual([]);
});

test("an answer from a document names the document and the search only runs once", async () => {
  script = (b) => (results(b).length ? { text: "Two missed visits, then a deposit.", cites: results(b)[0].content[0].title } : { tools: [{ name: "search_knowledge", input: { query: "missed visits deposit" } }] });
  const r = await say("What happens when someone misses?");
  expect(r.events.find((e) => e.t === "sources")).toEqual({ t: "sources", titles: ["Late and missed visits"] });
  expect(await itemsOf(r.chat)).toEqual([{ kind: "me", text: "What happens when someone misses?" }, { kind: "it", text: "Two missed visits, then a deposit.", sources: ["Late and missed visits"] }]);
  expect(await usedThisMonth(biz.id)).toBe(1);
});

test("a change waits for Confirm, runs once, and can't be answered twice", async () => {
  const at = freeDay().set({ hour: 10 });
  propose({ name: "book", input: { service_id: service.id, staff_id: staff.id, start: at.toFormat("yyyy-MM-dd'T'HH:mm"), customer_name: "Bilal Test" } });
  const count = async () => (await db.query<{ n: number }>("select count(*)::int as n from bookings where customer_name = 'Bilal Test'"))[0].n;
  const { chat, cards } = await say("Book Bilal");
  expect(cards).toHaveLength(1);
  expect(cards[0].summary).toContain(`Book Bilal Test for ${service.name} with ${staff.name}`);
  expect(await count()).toBe(0);
  const both = await Promise.allSettled([answer(chat, cards[0], true), answer(chat, cards[0], true)]);
  expect(both.filter((b) => b.status === "fulfilled")).toHaveLength(1);
  expect(await count()).toBe(1);
  await expect(answer(chat, cards[0], true)).rejects.toThrow();
  expect((await itemsOf(chat)).at(-1)).toMatchObject({ kind: "it", text: expect.stringContaining("Booked. Reference") });
});

test("two changes at once: the model carries on only when both are answered", async () => {
  propose({ name: "change_service", input: { service_id: service.id, price: 9000 } }, { name: "block_time_off", input: { staff_id: staff.id, first_day: "2030-01-07", last_day: "2030-01-09" } });
  const { chat, cards } = await say("Do both");
  expect(cards).toHaveLength(2);
  const price = cards.find((c) => c.summary.includes("price"))!, off = cards.find((c) => c !== price)!;
  expect((await answer(chat, price, false)).next).toBeNull();
  const done = await answer(chat, off, true);
  expect(done.text).toContain("said no");
  expect(done.text).toContain("Blocked out");
  expect((await db.query<Service>("select * from services where id = $1", [service.id]))[0].price_cents).toBe(service.price_cents);
});

test("writing something else counts as a no", async () => {
  propose({ name: "change_service", input: { service_id: service.id, price: 1 } });
  const { chat, cards } = await say("Make it 1 rupee");
  script = () => ({ text: "OK, leaving it." });
  const r = await say("Never mind, what time is it?", desk, chat.id);
  expect(r.text).toBe("OK, leaving it.");
  await expect(answer(chat, cards[0], true)).rejects.toThrow("already been answered");
  expect((await db.query<Service>("select * from services where id = $1", [service.id]))[0].price_cents).toBe(service.price_cents);
});

test("reception can't reach the owner's tools, and nobody can reach another business", async () => {
  const reception: Ctx = { ...desk, role: "reception" };
  propose({ name: "get_report", input: { from: "2026-01-01", to: "2026-12-31" } }, { name: "change_service", input: { service_id: service.id, price: 5 } });
  const r = await say("How much did we make?", reception);
  expect(r.cards).toHaveLength(0);
  expect(r.text.match(/ERR Only the owner/g)).toHaveLength(2);

  const [theirs] = await db.query<Service>("select * from services where business_id = $1 limit 1", [other.id]);
  const [booking] = await db.query<Booking>("select * from bookings where business_id = $1 and status = 'confirmed' and starts_at > now() limit 1", [other.id]);
  propose({ name: "change_service", input: { service_id: theirs.id, price: 5 } }, { name: "set_booking_status", input: { ref: booking.ref, to: "cancelled" } }, { name: "move_booking", input: { ref: booking.ref, start: "2027-01-05T10:00" } });
  const x = await say("Touch the salon");
  expect(x.cards).toHaveLength(0);
  expect(x.text.match(/ERR /g)).toHaveLength(3);
  await expect(openChat({ ...desk, biz: other }, { chatId: r.chat.id, userId: owner, text: "" })).rejects.toThrow("gone");
  await expect(openChat(desk, { chatId: r.chat.id, userId: other.id, text: "" })).rejects.toThrow("gone");
});

test("bad input and made-up tools come back as errors, not crashes", async () => {
  propose({ name: "book", input: { service_id: "1", start: "soon" } }, { name: "drop_everything", input: {} }, { name: "toString", input: {} }, { name: "list_bookings", input: { from: "2026-02-31", to: "2026-03-01" } }, { name: "book", input: { service_id: service.id, start: freeDay().set({ hour: 3 }).toFormat("yyyy-MM-dd'T'HH:mm"), customer_name: "X" } });
  const r = await say("Break it");
  expect(r.cards).toHaveLength(0);
  expect(r.text.match(/^ERR/gm)).toHaveLength(5);
  expect(r.text).toContain("isn't free");
});

test("the diary never hands over phone numbers, emails or notes", async () => {
  const today = DateTime.now().setZone(biz.timezone);
  propose({ name: "list_bookings", input: { from: today.toISODate(), to: today.plus({ days: 20 }).toISODate(), customer: "sana" } });
  const r = await say("When is Sana coming?");
  expect(r.text).toContain("Sana Malik");
  expect(r.text).toContain("has_note");
  expect(r.text).not.toMatch(/sensitive to cold|kilter\.demo|\+92/);
});

test("refusals, cut-off answers and faults leave a chat that still works", async () => {
  script = () => ({ text: "Half an ans", stop: "refusal" });
  const { chat, events } = await say("Something odd");
  expect(events.at(-1)).toMatchObject({ t: "text", d: "I can't help with that one." });
  script = () => ({ tools: [{ name: "change_service", input: { service_id: service.id, price: 2 } }], stop: "max_tokens" });
  const cut = await say("Long one", desk, chat.id);
  expect(cut.cards).toHaveLength(0);
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  script = () => ({ status: 401, text: "bad key" });
  expect((await say("Hello?", desk, chat.id)).events.at(-1)).toMatchObject({ t: "error", message: expect.stringContaining("key isn't working") });
  quiet.mockRestore();
  script = () => ({ text: "Back again." });
  expect((await say("And now?", desk, chat.id)).text).toBe("Back again.");
});

test("a model that never stops looking things up is stopped", async () => {
  script = () => ({ tools: [{ name: "list_due_back", input: {} }] });
  const before = api.seen.length;
  expect((await say("Loop")).text).toContain("still don't have an answer");
  expect(api.seen.length - before).toBe(10);
});

test("the monthly allowance holds, and customers can't use the owner's half", async () => {
  script = () => ({ text: "ok" });
  const pub: Ctx = { biz, role: null, kind: "public", t: english };
  await db.query("insert into assistant_usage (business_id, month, kind, questions) values ($1, date_trunc('month', now())::date, 'public', 100)", [biz.id]);
  await expect(say("Hi", pub, undefined, null)).rejects.toThrow("used up");
  expect((await say("Hi")).text).toBe("ok");
  await db.query("update assistant_usage set questions = 100 where business_id = $1", [biz.id]);
  await expect(say("Hi")).rejects.toThrow("all of this month's questions");
});

test("customers get only public tools and public documents", async () => {
  const pub: Ctx = { biz, role: null, kind: "public", t: english };
  expect(definitions("public").map((t) => t.name)).toEqual(["search_knowledge", "get_business", "find_times", "get_queue"]);
  propose({ name: "list_bookings", input: { from: "2026-12-01", to: "2026-12-31" } }, { name: "search_knowledge", input: { query: "family discount crowns lab" } });
  const r = await say("Who is booked today?", pub, undefined, null);
  expect(r.text).toContain("no such tool");
  expect(r.text).not.toMatch(/10%|six working days/);
});

test("free times read as ranges", () => {
  const t = (h: number, m = 0) => DateTime.fromObject({ year: 2027, month: 1, day: 5, hour: h, minute: m }, { zone: "Asia/Karachi" }).toMillis();
  expect(ranges([t(9), t(9, 15), t(9, 30), t(11)], "Asia/Karachi")).toBe("09:00-09:30, 11:00");
});
