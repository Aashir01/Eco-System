import { DateTime } from "luxon";

export type Range = { start: number; end: number }; // minutes from local midnight
export type Busy = { from: number; to: number }; // epoch ms

export type SlotInput = {
  date: string; // yyyy-mm-dd in the business's zone
  zone: string;
  hours: Range[];
  busy: Busy[];
  durationMin: number;
  bufferMin: number;
  leadMin: number;
  now: number;
  stepMin?: number;
};

/**
 * Start times (epoch ms) one member of staff can offer on one local day.
 * Works on wall-clock hours, so a 09:00 opening stays 09:00 when the clocks change,
 * and times the clocks skip are never offered.
 */
export function slotsFor(i: SlotInput): number[] {
  const step = i.stepMin ?? 15;
  const day = DateTime.fromISO(i.date, { zone: i.zone });
  if (!day.isValid) return [];
  const at = (min: number) =>
    min >= 1440
      ? day.plus({ days: 1 }).startOf("day")
      : day.set({ hour: Math.floor(min / 60), minute: min % 60, second: 0, millisecond: 0 });

  const out: number[] = [];
  for (const { start, end } of i.hours) {
    const close = at(end).toMillis();
    for (let min = start; min < end; min += step) {
      const local = at(min);
      if (local.hour * 60 + local.minute !== min) continue; // skipped by a clock change
      const from = local.toMillis();
      const to = from + i.durationMin * 60_000;
      if (to > close) break;
      if (from < i.now + i.leadMin * 60_000) continue;
      const until = to + i.bufferMin * 60_000;
      if (i.busy.some((b) => from < b.to && until > b.from)) continue;
      out.push(from);
    }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

export const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && DateTime.fromISO(s).isValid;
