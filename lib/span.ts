import { DateTime } from "luxon";
import { isDate } from "./slots";

/** The dates a report covers. Falls back to this month, and never runs past two years. */
export function reportSpan(o: { from?: string | null; to?: string | null }, zone: string, now = DateTime.now()) {
  const today = now.setZone(zone);
  const from = isDate(o.from) ? o.from : today.startOf("month").toISODate()!;
  const to = isDate(o.to) && o.to >= from ? o.to : isDate(o.from) ? from : today.toISODate()!;
  const limit = DateTime.fromISO(from).plus({ years: 2 }).toISODate()!;
  return { from, to: to > limit ? limit : to };
}

/** Text a customer typed must not run as a formula when the file opens in a spreadsheet. */
export const csvCell = (v: string | number) => {
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
