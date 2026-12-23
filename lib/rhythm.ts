import type { AppKey } from "./apps";
import { canReview } from "./booking";
import type { BookingView } from "./data";
import { plural, type T } from "./i18n/core";

export type Drift = { app: AppKey; last: BookingView; upcoming?: BookingView; value: number; text: string; due: boolean };

const due = (t: T, days: number) =>
  days < 14 ? plural(t, Math.max(1, Math.round(days)), "Due in {n} day", "Due in {n} days")
    : days < 60 ? plural(t, Math.round(days / 7), "Due in {n} week", "Due in {n} weeks") : plural(t, Math.round(days / 30.4), "Due in {n} month", "Due in {n} months");
const late = (t: T, days: number) =>
  days < 14 ? plural(t, Math.max(1, Math.round(days)), "{n} day late", "{n} days late")
    : days < 60 ? plural(t, Math.round(days / 7), "{n} week late", "{n} weeks late") : plural(t, Math.round(days / 30.4), "{n} month late", "{n} months late");

/** For each app, how far the time since the last visit has used up its interval. */
export function drifts(bookings: BookingView[], t: T, now = Date.now()): Drift[] {
  const out = new Map<AppKey, Drift>();
  for (const b of [...bookings].sort((x, y) => +y.starts_at - +x.starts_at)) {
    if (!canReview(b, now) || !b.rhythm_weeks || out.has(b.app)) continue;
    const upcoming = bookings.filter((k) => k.app === b.app && +k.starts_at > now && ["pending", "confirmed"].includes(k.status)).sort((x, y) => +x.starts_at - +y.starts_at)[0];
    const days = (now - +b.starts_at) / 864e5;
    const left = b.rhythm_weeks * 7 - days;
    const ratio = days / (b.rhythm_weeks * 7);
    out.set(b.app, {
      app: b.app, last: b, upcoming, due: !upcoming && left <= 0,
      value: upcoming ? 0 : Math.min(1, ratio * 0.8),
      text: upcoming ? t("Booked in") : left > 0 ? due(t, left) : late(t, -left),
    });
  }
  return [...out.values()].sort((a, b) => b.value - a.value);
}
