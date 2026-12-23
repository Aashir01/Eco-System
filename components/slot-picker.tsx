"use client";
import { DateTime } from "luxon";
import { useEffect, useState } from "react";
import { dayLong, dayName, time } from "@/lib/format";
import { useT } from "./i18n";

type Day = { date: string; slots: number[] };

/** A week of real times. `query` is everything /api/slots needs apart from the week. */
export function SlotPicker({ query, zone, city, value, onPick, startDate }: { query: string; zone: string; city: string; value: number | null; onPick: (ms: number | null) => void; startDate?: string }) {
  const t = useT();
  const today = DateTime.now().setZone(zone).toISODate()!;
  const [from, setFrom] = useState(startDate && startDate > today ? startDate : today);
  const [days, setDays] = useState<Day[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    setDays(null);
    setFailed(false);
    fetch(`/api/slots?${query}&from=${from}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { days: Day[] }) => {
        setDays(d.days);
        const chosen = value ? DateTime.fromMillis(value, { zone }).toISODate() : null;
        setDate(d.days.find((x) => x.date === chosen)?.date ?? d.days.find((x) => x.slots.length)?.date ?? d.days[0]?.date ?? null);
      })
      .catch((e) => { if (!stop.signal.aborted) { console.error(e); setFailed(true); } });
    return () => stop.abort();
    // The chosen time only decides which day opens first, so it doesn't need to refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, from, zone, retry]);

  const shift = (n: number) => { const d = DateTime.fromISO(from).plus({ days: n }).toISODate()!; setFrom(d < today ? today : d); onPick(null); };
  const slots = days?.find((d) => d.date === date)?.slots ?? [];
  const parts = [
    [t("Morning"), slots.filter((s) => DateTime.fromMillis(s, { zone }).hour < 12)],
    [t("Afternoon"), slots.filter((s) => { const h = DateTime.fromMillis(s, { zone }).hour; return h >= 12 && h < 17; })],
    [t("Evening"), slots.filter((s) => DateTime.fromMillis(s, { zone }).hour >= 17)],
  ] as const;
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const away = DateTime.now().setZone(here).offset !== DateTime.now().setZone(zone).offset;

  return (
    <div className="slots">
      <div className="week">
        <button type="button" className="step" onClick={() => shift(-7)} disabled={from <= today} aria-label={t("Earlier week")}>‹</button>
        <div className="days">
          {(days ?? Array.from({ length: 7 }, (_, i) => ({ date: DateTime.fromISO(from).plus({ days: i }).toISODate()!, slots: [] as number[] }))).map((d) => {
            const x = DateTime.fromISO(d.date, { zone: "utc" });
            return (
              <button key={d.date} type="button" className="day" aria-pressed={d.date === date} disabled={!d.slots.length} onClick={() => setDate(d.date)}
                aria-label={`${dayLong(+x, "utc", t.lang)}${t(", ")}${d.slots.length ? t("{n} times", { n: d.slots.length }) : t("nothing free")}`}>
                <span>{dayName(+x, "utc", t.lang)}</span><b>{x.day}</b><small>{!days ? "…" : d.slots.length || t("Full##day")}</small>
              </button>
            );
          })}
        </div>
        <button type="button" className="step" onClick={() => shift(7)} aria-label={t("Later week")}>›</button>
      </div>
      <div className="times" aria-busy={!days && !failed}>
        {failed ? <p>{t("We couldn't load the times.")} <button type="button" className="linkish" onClick={() => setRetry((r) => r + 1)}>{t("Try again")}</button></p>
          : !days ? <p className="soft">{t("Checking the diary…")}</p>
          : !days.some((d) => d.slots.length) ? <p>{t("Nothing free that week.")} <button type="button" className="linkish" onClick={() => shift(7)}>{t("Look at the week after")}</button></p>
          : parts.filter(([, s]) => s.length).map(([label, s]) => (
            <div key={label}>
              <h4>{label}</h4>
              <div className="time-grid">{s.map((ms) => <button key={ms} type="button" className="slot" aria-pressed={value === ms} onClick={() => onPick(ms)}>{time(ms, zone)}</button>)}</div>
            </div>
          ))}
        {days && away && <p className="soft small">{t("Times are {city} time.", { city })}</p>}
      </div>
    </div>
  );
}
