import { expect, test } from "vitest";
import { about, convert, CURRENCIES, money, only, parseFeed, roundAbout, type View } from "@/lib/currency";

const rates = { USD: 1, PKR: 276.26, GBP: 0.7834, AED: 3.6725 };
const view = (code: string): View => ({ code, rates, asOf: "2026-12-23" });

test("rupees read the way people write them, and dollars stay apart", () => {
  expect(money(250000, "PKR")).toBe("Rs 2,500");
  expect(money(4550, "GBP")).toBe("£45.50");
  expect([money(500, "USD"), money(500, "SGD"), money(500, "CAD")]).toEqual(["$5", "S$5", "CA$5"]);
});

test("converts through the dollar", () => {
  expect(convert(10000, "GBP", "PKR", rates)).toBeCloseTo((10000 / 0.7834) * 276.26);
  expect(convert(10000, "PKR", "PKR", {})).toBe(10000);
  expect(convert(10000, "XYZ", "PKR", rates)).toBeNull();
});

test("a converted price is rounded, a real one isn't converted", () => {
  expect(about(5500, "GBP", view("PKR"))).toBe("Rs 19,400");
  expect(about(250000, "PKR", view("PKR"))).toBeNull();
  expect(about(250000, "XYZ", view("PKR"))).toBeNull(); // no rate: show the real price instead
  expect(about(0, "GBP", view("PKR"))).toBeNull();
});

test("rounding never claims more than three figures or turns a price into zero", () => {
  expect(roundAbout(5273149)).toBe(5270000);
  expect(roundAbout(94)).toBe(90);
  expect(roundAbout(1849)).toBe(1800);
  expect(roundAbout(5)).toBeGreaterThan(0);
});

test("only the rates a page needs leave the server", () => {
  expect(only(view("PKR"), "GBP").rates).toEqual({ PKR: 276.26, GBP: 0.7834 });
});

test("a broken feed is refused whole", () => {
  const usd = Object.fromEntries(CURRENCIES.map((c) => [c.toLowerCase(), 2]));
  expect(parseFeed({ date: "2027-01-01", usd: { ...usd, btc: 0.00001, eek: "3" } }).rates).not.toHaveProperty("BTC");
  expect(() => parseFeed({ date: "2027-01-01", usd: { ...usd, pkr: 0 } })).toThrow("PKR");
  expect(() => parseFeed({ date: "2027-01-01", usd: { ...usd, pkr: "276" } })).toThrow("PKR");
  expect(() => parseFeed("<html>")).toThrow("shape");
  expect(() => parseFeed(null)).toThrow("shape");
});
