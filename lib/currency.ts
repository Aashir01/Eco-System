import { mark } from "./i18n/core";

/** Where the platform starts. Everything else is opt-in from here. */
export const HOME = { country: "Pakistan", currency: "PKR" } as const;

/** Currencies people can view prices in, in the order the platform launches. */
export const CURRENCY_GROUPS = [
  { label: mark("Pakistan"), items: [["PKR", mark("Pakistani rupee")]] },
  {
    label: mark("Asia and the Gulf"),
    items: [
      ["AED", mark("UAE dirham")], ["SAR", mark("Saudi riyal")], ["QAR", mark("Qatari riyal")], ["INR", mark("Indian rupee")], ["BDT", mark("Bangladeshi taka")], ["LKR", mark("Sri Lankan rupee")],
      ["MYR", mark("Malaysian ringgit")], ["SGD", mark("Singapore dollar")], ["IDR", mark("Indonesian rupiah")], ["TRY", mark("Turkish lira")], ["CNY", mark("Chinese yuan")], ["JPY", mark("Japanese yen")],
    ],
  },
  { label: mark("Europe and the UK"), items: [["EUR", mark("Euro")], ["GBP", mark("British pound")], ["CHF", mark("Swiss franc")], ["SEK", mark("Swedish krona")]] },
  { label: mark("America and Australia"), items: [["USD", mark("US dollar")], ["CAD", mark("Canadian dollar")], ["AUD", mark("Australian dollar")]] },
] as const;

export const CURRENCIES: string[] = CURRENCY_GROUPS.flatMap((g) => g.items.map(([code]) => code));

export type Rates = Record<string, number>; // units per US dollar

/** What the visitor wants to see prices in. */
export type View = { code: string; rates: Rates; asOf: string };

// Symbols that stay clear when several currencies share a page. "$" alone is US, "Rs" alone is Pakistan.
const SYMBOL: Record<string, string> = { PKR: "Rs ", LKR: "LKR ", BDT: "৳", MYR: "RM ", SGD: "S$", TRY: "₺", IDR: "Rp " };

export function money(cents: number, currency: string) {
  const digits = cents % 100 ? 2 : 0;
  const own = SYMBOL[currency];
  if (own) return own + new Intl.NumberFormat("en", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100);
  return new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100);
}

export function convert(cents: number, from: string, to: string, rates: Rates): number | null {
  if (from === to) return cents;
  const [a, b] = [rates[from], rates[to]];
  return a && b ? (cents / a) * b : null;
}

/** Three figures at most: "about Rs 52,731" claims more than a daily rate can. */
export function roundAbout(cents: number) {
  const units = cents / 100;
  if (units < 10) return Math.round(units * 10) * 10;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(units)) - 2);
  return Math.round(units / step) * step * 100;
}

/** The converted amount, rounded, or null when the price is already in the visitor's currency or has no rate. */
export function about(cents: number, currency: string, view: View): string | null {
  if (!cents || currency === view.code) return null;
  const c = convert(cents, currency, view.code, view.rates);
  return c === null ? null : money(roundAbout(c), view.code);
}

/** Only the rates one page needs, so the full table isn't sent to the browser. */
export const only = (view: View, ...codes: string[]): View => ({
  ...view,
  rates: Object.fromEntries([view.code, ...codes].filter((c) => view.rates[c]).map((c) => [c, view.rates[c]])),
});

/** Reads a feed shaped like { date, usd: { pkr: 276.2 } }. Throws unless the main currencies are all there. */
export function parseFeed(json: unknown): { asOf: string; rates: Rates } {
  const { date, usd } = (json ?? {}) as { date?: unknown; usd?: Record<string, unknown> };
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !usd || typeof usd !== "object") throw new Error("Rates feed has the wrong shape");
  const known = new Set(Intl.supportedValuesOf("currency"));
  const rates: Rates = {};
  for (const [k, v] of Object.entries(usd)) {
    const code = k.toUpperCase();
    if (known.has(code) && typeof v === "number" && Number.isFinite(v) && v > 0) rates[code] = v;
  }
  const missing = CURRENCIES.filter((c) => !rates[c]);
  if (missing.length) throw new Error(`Rates feed is missing ${missing.join(", ")}`);
  return { asOf: date, rates };
}
