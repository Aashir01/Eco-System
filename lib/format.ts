import { DateTime } from "luxon";
import { LANGS, mark, plural, type Lang, type T } from "./i18n/core";

export { money } from "./currency";

export function duration(min: number, t: T) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && plural(t, h, "{n} hr", "{n} hr##many"), m && t("{n} min", { n: m })].filter(Boolean).join(" ");
}

/** Dates follow the reader's language. Digits stay 0 to 9 in all of them, because prices and phone numbers do. */
const dt = (d: Date | number, zone: string, lang: Lang = "en") => DateTime.fromMillis(+d, { zone, locale: LANGS[lang].locale, numberingSystem: "latn" });
export const dayName = (d: Date | number, zone: string, lang: Lang) => dt(d, zone, lang).toFormat("ccc");
export const dayLong = (d: Date | number, zone: string, lang: Lang) => dt(d, zone, lang).toFormat("cccc d LLLL");
export const dayShort = (d: Date | number, zone: string, lang: Lang) => dt(d, zone, lang).toFormat("ccc d LLL");
export const time = (d: Date | number, zone: string) => dt(d, zone).toFormat("HH:mm");
export const isoDay = (d: Date | number, zone: string) => dt(d, zone).toISODate()!;
export const monthYear = (d: Date | number, lang: Lang) => dt(d, "utc", lang).toFormat("LLLL yyyy");

export const clock = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function parseClock(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const min = Number(m[1]) * 60 + Number(m[2]);
  return min <= 1440 && Number(m[2]) < 60 ? min : null;
}

/** "12 Zamzama Boulevard, Clifton, Karachi", without saying the area twice when the street already does. */
export const whereIs = (b: { address: string; area: string; city: string }) =>
  [b.address, b.address.toLowerCase().includes(b.area.toLowerCase()) ? "" : b.area, b.city].filter(Boolean).join(", ");

export const WEEKDAYS = [mark("Monday"), mark("Tuesday"), mark("Wednesday"), mark("Thursday"), mark("Friday"), mark("Saturday"), mark("Sunday")];
export const STATUS_LABEL = { pending: mark("Waiting for a yes"), confirmed: mark("Confirmed"), completed: mark("Done"), cancelled: mark("Cancelled"), declined: mark("Declined"), no_show: mark("Missed") };
