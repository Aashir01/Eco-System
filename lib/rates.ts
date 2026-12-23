import "server-only";
import { cookies } from "next/headers";
import { after } from "next/server";
import { cache } from "react";
import { CURRENCIES, HOME, parseFeed, type Rates, type View } from "./currency";
import { db, one, q } from "./db";

export const CURRENCY_COOKIE = "kilter_currency";

// Same free daily feed at two addresses. RATES_URL replaces both.
const FEEDS = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json",
  "https://latest.currency-api.pages.dev/v1/currencies/usd.min.json",
];

let kept: { at: number; rates: Rates; asOf: string } | undefined;

async function load() {
  if (kept && Date.now() - kept.at < 10 * 60_000) return kept;
  const [rows, sync] = await Promise.all([
    q<{ code: string; per_usd: number }>("select code, per_usd from rates"),
    one<{ as_of: string; due: boolean }>("select as_of::text as as_of, tried_at < now() - interval '12 hours' as due from rate_sync"),
  ]);
  kept = { at: Date.now(), rates: Object.fromEntries(rows.map((r) => [r.code, r.per_usd])), asOf: sync!.as_of };
  if (sync!.due) after(() => refreshRates().catch((e) => console.error("Exchange rates weren't refreshed:", e)));
  return kept;
}

/** Old rates stay in use when the feed is down. Returns the date of the new ones, or null if it's too soon to ask again. */
export async function refreshRates(): Promise<string | null> {
  // Stamping first means one server asks, once, however many pages are being served.
  if (!(await one("update rate_sync set tried_at = now() where tried_at < now() - interval '1 hour' returning 1 as x"))) return null;
  const urls = process.env.RATES_URL ? [process.env.RATES_URL] : FEEDS;
  let last: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      const { asOf, rates } = parseFeed(await res.json());
      await (await db()).tx(async (t) => {
        await t(
          `insert into rates (code, per_usd) select key, value::float8 from jsonb_each_text($1::text::jsonb)
           on conflict (code) do update set per_usd = excluded.per_usd`,
          [JSON.stringify(rates)],
        );
        await t("update rate_sync set as_of = $1::text::date", [asOf]);
      });
      kept = undefined;
      return asOf;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export const currencyView = cache(async (): Promise<View> => {
  const picked = (await cookies()).get(CURRENCY_COOKIE)?.value;
  const { rates, asOf } = await load();
  return { code: picked && CURRENCIES.includes(picked) ? picked : HOME.currency, rates, asOf };
});
