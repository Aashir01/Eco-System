import { DateTime } from "luxon";

export { money } from "./currency";

export function duration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(" ");
}

const dt = (d: Date | number, zone: string) => DateTime.fromMillis(+d, { zone, locale: "en-GB" });
export const dayLong = (d: Date | number, zone: string) => dt(d, zone).toFormat("cccc d LLLL");
export const dayShort = (d: Date | number, zone: string) => dt(d, zone).toFormat("ccc d LLL");
export const time = (d: Date | number, zone: string) => dt(d, zone).toFormat("HH:mm");
export const isoDay = (d: Date | number, zone: string) => dt(d, zone).toISODate()!;
export const monthYear = (d: Date | number) => dt(d, "utc").toFormat("LLLL yyyy");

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

export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const STATUS_LABEL = { pending: "Waiting for a yes", confirmed: "Confirmed", completed: "Done", cancelled: "Cancelled", declined: "Declined", no_show: "Missed" };
