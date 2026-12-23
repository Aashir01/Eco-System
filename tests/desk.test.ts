import { DateTime } from "luxon";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createBooking } from "@/lib/booking";
import { kmBetween, search } from "@/lib/data";
import { migrate, openPglite, type Db } from "@/lib/db";
import { bookAtDesk, dueBack, moveAtDesk, report } from "@/lib/desk";
import { seed } from "@/lib/seed";
import { csvCell, reportSpan } from "@/lib/span";
import type { Business, Service, Staff } from "@/lib/types";

vi.mock("next/server", () => ({ after: () => {} }));

let db: Db, biz: Business, service: Service, team: Staff[];
beforeAll(async () => {
  db = await openPglite();
  await migrate(db);
  await seed(db);
  (globalThis as { __kilterDb?: Promise<Db> }).__kilterDb = Promise.resolve(db);
  [biz] = await db.query<Business>("select * from businesses where slug = 'bright-street-dental'");
  [service] = await db.query<Service>("select * from services where business_id = $1 order by sort limit 1", [biz.id]);
  team = await db.query<Staff>("select s.* from staff s join staff_services x on x.staff_id = s.id where x.service_id = $1 order by s.sort", [service.id]);
});
afterAll(() => db.close());

const monday = () => { let d = DateTime.now().setZone(biz.timezone).plus({ days: 25 }).startOf("day"); while (d.weekday !== 1) d = d.plus({ days: 1 }); return d; };

test("the desk can move a booking late, hand it on, and not into a taken time", async () => {
  const at = monday().set({ hour: 11 });
  const o = { serviceId: service.id, start: +at, name: "A", phone: "", note: "" };
  const a = await bookAtDesk(biz, { ...o, staffId: team[0].id });
  await bookAtDesk(biz, { ...o, staffId: team[1].id, name: "B" });
  await expect(moveAtDesk(biz, a.ref, +at, team[1].id)).rejects.toThrow("took that time");
  const moved = await moveAtDesk(biz, a.ref, +at.plus({ hours: 1 }), team[1].id);
  expect([moved.staff_id, +moved.starts_at, moved.status]).toEqual([team[1].id, +at.plus({ hours: 1 }), "confirmed"]);
  const [other] = await db.query<Business>("select * from businesses where slug = 'olive-and-oak-hair'");
  await expect(moveAtDesk(other, a.ref, +at)).rejects.toThrow("isn't in this diary");
});

test("asking for a woman books a woman", async () => {
  const at = +monday().set({ hour: 11 }).plus({ days: 7 });
  const women = new Set(team.filter((s) => s.gender === "woman").map((s) => s.id));
  expect(women.size).toBeGreaterThan(0);
  expect(women.size).toBeLessThan(team.length);
  const b = await createBooking(db, { biz, service, women: true, start: at, note: "", customer: { id: null, name: "C", email: "", phone: "" }, source: "desk" });
  expect(women.has(b.staff_id)).toBe(true);
});

test("reports count visits on the business's own day, and leave missed ones out of income", async () => {
  await db.query("delete from bookings where business_id = $1 and starts_at < '2025-01-01'", [biz.id]);
  const add = (at: string, status: string, price: number) => db.query(
    `insert into bookings (ref, business_id, service_id, staff_id, customer_name, service_name, starts_at, ends_at, busy_until, price_cents, currency, status, source)
     values ($1, $2, $3, $4, 'R', 'Check', $5, $5::timestamptz + interval '30 min', $5::timestamptz + interval '30 min', $6, 'PKR', $7, 'desk')`, [crypto.randomUUID().slice(0, 8), biz.id, service.id, team[0].id, at, price, status]);
  await add("2024-03-01T00:30:00+05:00", "completed", 10000); // 29 February in UTC, 1 March in Lahore
  await add("2024-03-31T23:00:00+05:00", "confirmed", 20000); // nobody marked it, but it's over
  await add("2024-03-10T10:00:00+05:00", "no_show", 50000);
  await add("2024-04-01T00:10:00+05:00", "completed", 90000);
  const r = await report(biz, "2024-03-01", "2024-03-31");
  expect(r.total).toMatchObject({ visits: 2, income: 30000, missed: 1, lost: 50000 });
  expect(r.staff).toEqual([{ name: team[0].name, visits: 2, income: 30000, missed: 1 }]);
});

test("due back lists people past their gap with nothing booked", async () => {
  const [salon] = await db.query<Business>("select * from businesses where slug = 'olive-and-oak-hair'");
  const [spa] = await db.query<Business>("select * from businesses where app = 'steep' and city = 'Lahore' order by name limit 1");
  for (const b of [salon, spa, biz]) for (const d of await dueBack(b)) expect(+d.due).toBeLessThan(Date.now());
  expect(await dueBack(biz)).toEqual([]); // the demo customer has one booked
});

test("search puts the visitor's own country first, pages without repeats, and filters", async () => {
  const pk = await search({ app: "enamel", currency: "PKR" });
  expect(pk.total).toBe(6);
  expect(pk.list.slice(0, 4).every((b) => b.currency === "PKR")).toBe(true);
  expect((await search({ app: "enamel", currency: "GBP" })).list[0].currency).toBe("GBP");
  const pages = await Promise.all([1, 2, 3, 4].map((page) => search({ app: "enamel", page, size: 2 })));
  expect(new Set(pages.flatMap((p) => p.list.map((b) => b.id))).size).toBe(6);
  expect(pages[3].list).toEqual([]);
  expect((await search({ app: "steep", womenOnly: true })).list.map((b) => b.name).sort()).toEqual(["Hammam Zayt", "Slow Hands"]);
  expect((await search({ app: "mane", city: "Lahore", area: "Nowhere" })).total).toBe(0);
  const near = await search({ app: "enamel", sort: "near", near: { lat: 51.5, lng: -0.1 } });
  expect(near.list[0].city).toBe("London");
  expect(kmBetween({ lat: 31.52, lng: 74.36 }, { lat: 24.86, lng: 67.0 })).toBeGreaterThan(1000);
});

test("report dates and spreadsheet cells", () => {
  expect(reportSpan({ from: "2026-05-10", to: "2026-05-01" }, "Asia/Karachi")).toEqual({ from: "2026-05-10", to: "2026-05-10" });
  expect(reportSpan({ from: "2020-01-01", to: "2026-01-01" }, "Asia/Karachi").to).toBe("2022-01-01");
  expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
  expect(csvCell("Khan, Ali")).toBe('"Khan, Ali"');
});
