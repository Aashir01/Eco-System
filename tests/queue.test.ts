import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { DateTime } from "luxon";
import { availability, createBooking } from "@/lib/booking";
import { migrate, openPglite, type Db } from "@/lib/db";
import { report } from "@/lib/desk";
import { gapsIn, line, type Chair, type InLine } from "@/lib/line";
import { aheadOf, callNext, finish, queueOf, setPaused, setToken, takeToken, takingNow, tokenById, turnFor } from "@/lib/queue";
import type { Business, Service, Staff } from "@/lib/types";

const H = 3_600_000;
const chair = (id: string, gaps: [number, number][], o: Partial<Chair> = {}): Chair => ({ id, woman: false, services: ["cut"], gaps: gaps.map(([a, b]) => ({ from: a * H, to: b * H })), ...o });
const want = (id: string, minutes = 60, o: Partial<InLine> = {}): InLine => ({ id, service: "cut", minutes, staff: null, women: false, ...o });
const at = (m: ReturnType<typeof line>, id: string) => { const x = m.get(id); return x && [x.at / H, x.staff]; };

test("bookings and breaks cut a shift into gaps", () => {
  expect(gapsIn([{ from: 9, to: 13 }, { from: 14, to: 18 }], [{ from: 10, to: 11 }, { from: 12, to: 15 }, { from: 20, to: 21 }], 9.5))
    .toEqual([{ from: 9.5, to: 10 }, { from: 11, to: 12 }, { from: 15, to: 18 }]);
  expect(gapsIn([{ from: 9, to: 12 }], [{ from: 8, to: 13 }], 0)).toEqual([]);
});

test("people waiting fill the first gap that fits, in order", () => {
  const m = line([chair("a", [[9, 10], [11, 14]])], [want("1"), want("2", 90), want("3"), want("4")]);
  expect([at(m, "1"), at(m, "2"), at(m, "3"), at(m, "4")]).toEqual([[9, "a"], [11, "a"], [12.5, "a"], null]);
});

test("a short visit can use a gap a long one couldn't", () => {
  const m = line([chair("a", [[9, 9.5], [11, 14]])], [want("long", 60), want("short", 30)]);
  expect([at(m, "long"), at(m, "short")]).toEqual([[11, "a"], [9, "a"]]);
});

test("the person, the woman and the service that were asked for are kept to", () => {
  const chairs = [chair("m", [[9, 12]]), chair("w", [[10, 12]], { woman: true, services: ["cut", "nails"] })];
  const m = line(chairs, [want("1", 60, { women: true }), want("2", 60, { staff: "m" }), want("3", 60, { service: "nails" }), want("4", 60, { staff: "m", service: "nails" })]);
  expect([at(m, "1"), at(m, "2"), at(m, "3"), at(m, "4")]).toEqual([[10, "w"], [9, "m"], [11, "w"], null]);
});

/* ---------- with a database ---------- */

let db: Db, biz: Business, services: Service[], staff: Staff[];

beforeAll(async () => {
  db = await openPglite();
  await migrate(db);
  (globalThis as { __kilterDb?: Promise<Db> }).__kilterDb = Promise.resolve(db);
  const [u] = await db.query<{ id: string }>("insert into users (email, name, password_hash) values ('o@x.test', 'O', 'x') returning id");
  // A zone where it's the middle of the day right now, so these run the same at any hour.
  const zone = `Etc/GMT${((h) => (h > 0 ? `-${h}` : h < 0 ? `+${-h}` : ""))((12 - new Date().getUTCHours() + 36) % 24 - 12 || 0)}`;
  [biz] = await db.query<Business>(`insert into businesses (app, slug, name, owner_id, city, country, address, timezone, currency, status, walkins, lead_minutes)
    values ('fade', 'q', 'Q', $1, 'Lahore', 'Pakistan', '1', $2, 'PKR', 'live', true, 0) returning *`, [u.id, zone]);
  services = await db.query<Service>("insert into services (business_id, category, name, duration_min, buffer_min, price_cents, sort) values ($1, 'fade', 'Cut', 30, 0, 100000, 0), ($1, 'beard', 'Shave', 20, 0, 50000, 1) returning *", [biz.id]);
  staff = await db.query<Staff>("insert into staff (business_id, name, gender, sort) values ($1, 'Ali', 'man', 0), ($1, 'Sana', 'woman', 1) returning *", [biz.id]);
  await db.query("insert into staff_services select s.id, v.id from staff s, services v where not (s.name = 'Sana' and v.name = 'Shave')");
  await db.query("insert into staff_hours (staff_id, weekday, start_min, end_min) select s.id, d, 0, 1440 from staff s, generate_series(1, 7) d");
});
afterAll(() => db.close());
beforeEach(async () => { await db.query("delete from tokens"); await db.query("delete from bookings"); await setPaused(biz, false); });

let n = 0;
const take = (o: Partial<Parameters<typeof takeToken>[1]> = {}) => takeToken(biz, { serviceId: services[0].id, staffId: null, women: false, name: `P${++n}`, phone: "", customerId: null, source: "desk", ...o });
const numbers = async () => (await queueOf(biz)).waiting.map((w) => w.number);

test("numbers go up, waits follow the people serving", async () => {
  const all = [await take(), await take(), await take()];
  expect(all.map((x) => x.number)).toEqual([1, 2, 3]);
  const k = await queueOf(biz);
  expect(takingNow(biz, k)).toBe(true);
  const mins = k.waiting.map((w) => Math.round((w.turn!.at - k.waiting[0].turn!.at) / 60_000));
  expect(mins).toEqual([0, 0, 30]);
  expect(aheadOf(k, all[2].id)).toBe(2);
});

test("ten people pressing at once get ten different numbers", async () => {
  const got = await Promise.all(Array.from({ length: 10 }, (_, i) => take({ source: "online", phone: `0300 111 22${10 + i}` })));
  expect(new Set(got.map((x) => x.number)).size).toBe(10);
});

test("one phone or account holds one token at a time", async () => {
  const a = await take({ source: "online", phone: "+92 300 1234567" });
  await expect(take({ source: "online", phone: "0300-1234567" })).rejects.toThrow("already a token");
  await setToken(biz.id, a.id, "left");
  expect((await take({ source: "online", phone: "0300-1234567" })).number).toBe(2);
});

test("calling respects wishes and never serves two people at once", async () => {
  await take({ serviceId: services[1].id }); // a shave, which Sana doesn't do
  await take({ women: true });
  await callNext(biz, staff[1].id);
  let k = await queueOf(biz);
  expect(k.serving.map((s) => [s.number, s.served_by])).toEqual([[2, staff[1].id]]);
  await expect(callNext(biz, staff[1].id)).rejects.toThrow("first");
  const both = await Promise.allSettled([callNext(biz, staff[0].id), callNext(biz, staff[0].id)]);
  expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  k = await queueOf(biz);
  expect(k.serving).toHaveLength(2);
  await expect(take({ serviceId: services[1].id, staffId: staff[1].id })).rejects.toThrow("Nobody on the team");
});

test("someone being served can't be booked online for the same time", async () => {
  const free = async () => (await availability(db, { biz, service: services[0], staffId: staff[0].id, from: DateTime.now().setZone(biz.timezone).toISODate()!, days: 1 }))[0].slots[0].start;
  const before = await free();
  await take({ staffId: staff[0].id });
  await callNext(biz, staff[0].id);
  expect(await free()).toBeGreaterThanOrEqual(Date.now() + 29 * 60_000);
  expect(before).toBeLessThan(Date.now() + 16 * 60_000);
});

test("a finished walk-in is a visit in the reports, even if it ran into a booking", async () => {
  const slot = (await availability(db, { biz, service: services[0], staffId: staff[0].id, from: DateTime.now().setZone(biz.timezone).toISODate()!, days: 1 }))[0].slots[0].start;
  await createBooking(db, { biz, service: services[0], staffId: staff[0].id, start: slot, note: "", customer: { id: null, name: "Booked", email: "", phone: "" }, source: "desk" });
  const a = await take({ staffId: staff[0].id }), b = await take({ staffId: staff[0].id });
  await callNext(biz, staff[0].id);
  // Pretend it started an hour ago and is ending after the booking began.
  await db.query("update tokens set called_at = now() - interval '1 hour' where id = $1", [a.id]);
  await db.query("update bookings set starts_at = now() - interval '10 minutes', ends_at = now() + interval '20 minutes', busy_until = now() + interval '20 minutes'");
  await finish(biz, a.id, true);
  const k = await queueOf(biz);
  expect([k.done, k.serving[0].id]).toEqual([1, b.id]);
  const day = DateTime.now().setZone(biz.timezone);
  const r = await report(biz, day.minus({ days: 1 }).toISODate()!, day.toISODate()!);
  expect(r.total).toMatchObject({ visits: 1, walkins: 1, income: 100000, online: 0 });
  expect((await tokenById(a.id))!.booking_id).toBeTruthy();
  await expect(finish(biz, a.id, false)).rejects.toThrow("moved on");
});

test("someone who missed their turn comes back with the same number, ahead of later ones", async () => {
  const a = await take(); await take();
  await callNext(biz, staff[0].id);
  await setToken(biz.id, a.id, "missed");
  expect(await numbers()).toEqual([2]);
  await setToken(biz.id, a.id, "waiting");
  expect(await numbers()).toEqual([1, 2]);
  await expect(setToken(crypto.randomUUID(), a.id, "left")).rejects.toThrow("moved on");
});

test("pausing stops phones but not the desk, and only for today", async () => {
  await setPaused(biz, true);
  await expect(take({ source: "online", phone: "03001234567" })).rejects.toThrow("aren't giving out tokens");
  await take();
  await db.query("update businesses set walkins_paused_on = walkins_paused_on - 1");
  expect(takingNow(biz, await queueOf(biz))).toBe(true);
});

test("no token when nothing fits before closing", async () => {
  const k = await queueOf(biz);
  expect(turnFor(k, { serviceId: services[0].id, minutes: 30, staffId: null, women: false })).not.toBeNull();
  expect(turnFor(k, { serviceId: services[0].id, minutes: 24 * 60, staffId: null, women: false })).toBeNull();
});
