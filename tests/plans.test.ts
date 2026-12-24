import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { migrate, openPglite, type Db } from "@/lib/db";
import { claim, decide, paymentsOf, planOf } from "@/lib/plans";
import type { Business } from "@/lib/types";
import { dial, reach } from "@/lib/whatsapp";

test("phone numbers become ones WhatsApp accepts", () => {
  for (const n of ["0300 1234567", "300-1234567", "+92 300 1234567", "+92 0300 1234567", "0092 300 1234567", "923001234567"]) expect(dial(n, "Pakistan"), n).toBe("923001234567");
  expect(dial("0300 1234567", " pakistan ")).toBe("923001234567");
  expect(dial("020 7946 0000", "United Kingdom")).toBe("442079460000");
  expect(dial("+971 50 123 4567", "Pakistan")).toBe("971501234567");
  for (const [n, c] of [["042 35761234", "Pakistan"], ["0300 12345", "Pakistan"], ["", "Pakistan"], ["050 123 4567", "Narnia"]]) expect(dial(n, c), n).toBeNull();
  expect(reach("03001234567", "Pakistan", "آپ & me?")).toBe(`https://wa.me/923001234567?text=${encodeURIComponent("آپ & me?")}`);
});

let db: Db, user: string, a: Business, b: Business;
const biz = async (id: string) => (await db.query<Business>("select * from businesses where id = $1", [id]))[0];
beforeAll(async () => {
  db = await openPglite();
  await migrate(db);
  (globalThis as { __kilterDb?: Promise<Db> }).__kilterDb = Promise.resolve(db);
  user = (await db.query<{ id: string }>("insert into users (email, name, password_hash) values ('o@x.test', 'O', 'x') returning id"))[0].id;
  [a, b] = await db.query<Business>(`insert into businesses (app, slug, name, owner_id, city, country, address, timezone, currency, status)
    select 'fade', s, s, $1, 'Lahore', 'Pakistan', '1', 'Asia/Karachi', 'PKR', 'live' from unnest(array['a', 'b']) s returning *`, [user]);
});
afterAll(() => db.close());
beforeEach(async () => { await db.query("delete from plan_payments"); await db.query("update businesses set plan = 'solo', plan_until = null"); });
const pay = (x: Business, o: object = {}) => claim(x, user, { plan: "team", months: 3, reference: "1234 567 8901", sender: "03001234567", ...o });
const months = (d: Date | null) => Math.round((+d! - Date.now()) / 2_630_000_000);

test("the server works out the amount, and nothing changes until it's confirmed", async () => {
  const p = await pay(a);
  expect(p).toMatchObject({ amount_cents: 1350000, reference: "12345678901", state: "waiting" });
  expect(planOf(await biz(a.id))).toBe("solo");
  const d = await decide(p.id, user, true);
  expect([planOf(await biz(a.id)), months(d.until)]).toEqual(["team", 3]);
});

test("one transaction pays once, for one business", async () => {
  await pay(a);
  await expect(pay(a, { reference: "99999999" })).rejects.toThrow("still checking");
  await expect(pay(b)).rejects.toThrow("already been used");
  const both = await Promise.allSettled([pay(b, { reference: "777777" }), pay(b, { reference: "888888" })]);
  expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
});

test("two admins pressing at once add the time once", async () => {
  const p = await pay(a);
  const r = await Promise.allSettled([decide(p.id, user, true), decide(p.id, user, true)]);
  expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(months((await biz(a.id)).plan_until)).toBe(3);
});

test("a refused payment changes nothing and can be sent again", async () => {
  const p = await pay(a);
  await decide(p.id, user, false, "Wrong amount");
  expect(planOf(await biz(a.id))).toBe("solo");
  await pay(a);
  expect((await paymentsOf(a.id)).map((x) => x.state)).toEqual(["waiting", "refused"]);
});

test("paying early adds time, changing plan starts afresh, and an ended plan is Solo", async () => {
  await decide((await pay(a)).id, user, true);
  await decide((await pay(a, { reference: "222222", months: 1 })).id, user, true);
  expect(months((await biz(a.id)).plan_until)).toBe(4);
  await decide((await pay(a, { reference: "333333", plan: "house", months: 1 })).id, user, true);
  expect([planOf(await biz(a.id)), months((await biz(a.id)).plan_until)]).toEqual(["house", 1]);
  await db.query("update businesses set plan_until = now() - interval '1 minute' where id = $1", [a.id]);
  expect(planOf(await biz(a.id))).toBe("solo");
});

test("made-up plans, lengths and IDs are refused", async () => {
  for (const o of [{ plan: "solo" }, { plan: "toString" }, { months: 2 }, { reference: "abc" }, { reference: "nodigits" }, { sender: "12" }]) await expect(pay(a, o)).rejects.toThrow();
  expect(await paymentsOf(a.id)).toHaveLength(0);
});
