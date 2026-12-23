import { afterAll, beforeAll, expect, test } from "vitest";
import { migrate, openPglite, type Db } from "@/lib/db";
import { seed } from "@/lib/seed";

let db: Db;
beforeAll(async () => {
  db = await openPglite();
  await migrate(db);
});
afterAll(() => db.close());

test("migrations and demo data load, once", async () => {
  expect(await seed(db)).toBe(true);
  expect(await seed(db)).toBe(false);
  expect(await migrate(db)).toEqual([]);
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from businesses where status = 'live'");
  expect(n).toBe(48);
});
