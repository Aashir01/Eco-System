import { DateTime } from "luxon";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { availability, BookingError, canChange, canReview, createBooking, moveBooking, nextFree, nextSteps } from "@/lib/booking";
import { migrate, openPglite, type Db } from "@/lib/db";
import type { Business, Service } from "@/lib/types";

const now = DateTime.fromISO("2027-01-11T08:00", { zone: "Europe/London" }).toMillis(); // a Monday
const start = DateTime.fromISO("2027-01-12T09:00", { zone: "Europe/London" }).toMillis();
const who = (name: string) => ({ id: null, name, email: "", phone: "" });
let db: Db, biz: Business, service: Service, ann: string, bob: string;

beforeAll(async () => {
  db = await openPglite();
  await migrate(db);
  const [u] = await db.query<{ id: string }>("insert into users (email, name, password_hash) values ('a@b.c', 'A', 'x') returning id");
  [biz] = await db.query<Business>(
    `insert into businesses (app, slug, name, owner_id, city, country, address, timezone, currency, status, cancel_hours, lead_minutes)
     values ('enamel', 'x', 'X', $1, 'London', 'UK', '1', 'Europe/London', 'GBP', 'live', 24, 0) returning *`, [u.id]);
  [service] = await db.query<Service>(
    "insert into services (business_id, category, name, duration_min, buffer_min, price_cents) values ($1, 'checkup', 'Check', 60, 0, 5000) returning *", [biz.id]);
  [ann, bob] = (await db.query<{ id: string }>("insert into staff (business_id, name, sort) values ($1, 'Ann', 0), ($1, 'Bob', 1) returning id", [biz.id])).map((r) => r.id);
  for (const s of [ann, bob]) {
    await db.query("insert into staff_services values ($1, $2)", [s, service.id]);
    await db.query("insert into staff_hours (staff_id, weekday, start_min, end_min) values ($1, 2, 540, 660)", [s]);
  }
});
beforeEach(() => db.query("delete from bookings"));
afterAll(() => db.close());

const book = (o: Partial<Parameters<typeof createBooking>[1]> = {}) =>
  createBooking(db, { biz, service, start, note: "", customer: who("C"), source: "online", now, ...o });

test("ten people racing for one person's slot: one gets it", async () => {
  const res = await Promise.allSettled(Array.from({ length: 10 }, () => book({ staffId: ann })));
  expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  for (const r of res) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(BookingError);
});

test("'anyone' spreads across the team, then runs out", async () => {
  const a = await book();
  const b = await book();
  expect(new Set([a.staff_id, b.staff_id])).toEqual(new Set([ann, bob]));
  await expect(book()).rejects.toThrow("just took");
});

test("the database refuses an overlap even if the app code doesn't", async () => {
  const b = await book({ staffId: ann });
  await expect(
    db.query("insert into bookings select (jsonb_populate_record(k, '{\"ref\":\"DUP\",\"id\":\"00000000-0000-4000-8000-000000000001\"}')).* from bookings k where id = $1", [b.id]),
  ).rejects.toMatchObject({ code: "23P01" });
});

test("a cancelled booking frees its time", async () => {
  const b = await book({ staffId: ann });
  await db.query("update bookings set status = 'cancelled' where id = $1", [b.id]);
  await expect(book({ staffId: ann })).resolves.toMatchObject({ status: "confirmed" });
});

test("can't book times that aren't offered", async () => {
  await expect(book({ start: start + 7 * 60_000 })).rejects.toBeInstanceOf(BookingError); // off the grid
  await expect(book({ start: start + 5 * 3.6e6 })).rejects.toBeInstanceOf(BookingError); // closed
  await expect(book({ start: start - 7 * 864e5 })).rejects.toBeInstanceOf(BookingError); // past
  await expect(book({ start: start + 700 * 864e5 })).rejects.toBeInstanceOf(BookingError); // too far ahead
  await expect(book({ start: NaN })).rejects.toBeInstanceOf(BookingError);
  await expect(book({ biz: { ...biz, status: "pending" } })).rejects.toThrow("isn't taking");
});

test("needs confirming when the business wants that, except from the desk", async () => {
  const slow = { ...biz, auto_confirm: false };
  expect((await book({ biz: slow })).status).toBe("pending");
  expect((await book({ biz: slow, source: "desk" })).status).toBe("confirmed");
});

test("time off closes the diary", async () => {
  await db.query("insert into time_off (staff_id, starts_at, ends_at) values ($1, $2, $3)", [ann, new Date(start).toISOString(), new Date(start + 864e5).toISOString()]);
  const [day] = await availability(db, { biz, service, staffId: ann, from: "2027-01-12", days: 1, now });
  expect(day.slots).toEqual([]);
  await db.query("delete from time_off");
});

test("moving keeps the person and may overlap the booking's own old time", async () => {
  const b = await book({ staffId: ann });
  const moved = await moveBooking(db, { booking: b, biz, service, start: start + 30 * 60_000, now });
  expect(+moved.starts_at).toBe(start + 30 * 60_000);
  expect(moved.staff_id).toBe(ann);
});

test("customers can't change a booking inside the notice period", async () => {
  const b = await book();
  expect(canChange(b, biz, start - 25 * 3.6e6)).toBe(true);
  expect(canChange(b, biz, start - 23 * 3.6e6)).toBe(false);
  await expect(moveBooking(db, { booking: b, biz, service, start: start + 3.6e6, now: start - 23 * 3.6e6 })).rejects.toThrow("too late");
});

test("next free time skips what's taken", async () => {
  expect((await nextFree(db, [biz.id], undefined, now)).get(biz.id)).toBe(start);
  await book({ staffId: ann });
  await book({ staffId: bob });
  expect((await nextFree(db, [biz.id], undefined, now)).get(biz.id)).toBe(start + 3.6e6);
  expect((await nextFree(db, [biz.id], "braces", now)).size).toBe(0);
});

test("reviews and desk actions follow the visit", async () => {
  const b = await book();
  expect(canReview(b, start)).toBe(false);
  expect(canReview(b, start + 2 * 3.6e6)).toBe(true);
  expect(canReview({ ...b, status: "cancelled" }, start + 2 * 3.6e6)).toBe(false);
  expect(nextSteps(b, start - 1).map((n) => n.to)).toEqual(["cancelled"]);
  expect(nextSteps(b, start).map((n) => n.to)).toEqual(["completed", "no_show"]);
});
