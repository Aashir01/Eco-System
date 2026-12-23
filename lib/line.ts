import type { Busy } from "./slots";

export type Gap = { from: number; to: number };
export type Chair = { id: string; woman: boolean; services: string[]; gaps: Gap[] };
export type InLine = { id: string; service: string; minutes: number; staff: string | null; women: boolean };
export type Turn = { at: number; staff: string };

/** Who may take whom: they offer the service, and they're the person or the woman that was asked for. */
export const canTake = (c: Pick<Chair, "id" | "woman" | "services">, w: Pick<InLine, "service" | "staff" | "women">) =>
  c.services.includes(w.service) && (!w.staff || w.staff === c.id) && (!w.women || c.woman);

/** What's left of someone's shifts after everything already in their diary. */
export function gapsIn(shifts: Gap[], busy: Busy[], now: number): Gap[] {
  let out = shifts.map((s) => ({ from: Math.max(s.from, now), to: s.to }));
  for (const b of busy) out = out.flatMap((g) => (b.to <= g.from || b.from >= g.to ? [g] : [{ from: g.from, to: b.from }, { from: b.to, to: g.to }]));
  return out.filter((g) => g.to > g.from).sort((a, b) => a.from - b.from);
}

/**
 * When each person waiting can expect their turn. Everyone in order takes the earliest gap that's long enough with
 * someone who can see them. A short visit may slip in front of a long one that wouldn't have fitted there.
 * Null means there's no room left today.
 */
export function line(chairs: Chair[], waiting: InLine[]): Map<string, Turn | null> {
  const free = new Map(chairs.map((c) => [c.id, [...c.gaps]]));
  const out = new Map<string, Turn | null>();
  for (const w of waiting) {
    const need = w.minutes * 60_000;
    let best: (Turn & { n: number }) | null = null;
    for (const c of chairs) {
      if (!canTake(c, w)) continue;
      const n = free.get(c.id)!.findIndex((g) => g.to - g.from >= need);
      if (n >= 0 && (!best || free.get(c.id)![n].from < best.at)) best = { at: free.get(c.id)![n].from, staff: c.id, n };
    }
    if (best) {
      const g = free.get(best.staff)!;
      const rest = { from: best.at + need, to: g[best.n].to };
      g.splice(best.n, 1, ...(rest.to > rest.from ? [rest] : []));
    }
    out.set(w.id, best && { at: best.at, staff: best.staff });
  }
  return out;
}
