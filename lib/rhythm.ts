import type { AppKey } from "./apps";
import { canReview } from "./booking";
import type { BookingView } from "./data";
import { plural } from "./format";

export type Drift = { app: AppKey; last: BookingView; upcoming?: BookingView; value: number; text: string; due: boolean };

const span = (days: number) => (days < 14 ? plural(Math.max(1, Math.round(days)), "day") : days < 60 ? plural(Math.round(days / 7), "week") : plural(Math.round(days / 30.4), "month"));

/** For each app, how far the time since the last visit has used up its interval. */
export function drifts(bookings: BookingView[], now = Date.now()): Drift[] {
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
      text: upcoming ? "Booked in" : left > 0 ? `Due in ${span(left)}` : `${span(-left)} late`,
    });
  }
  return [...out.values()].sort((a, b) => b.value - a.value);
}
