"use client";
import { useRouter } from "next/navigation";
import type { AppKey } from "@/lib/apps";
import { useT } from "../i18n";
import { type T } from "@/lib/i18n/core";

/**
 * What someone marks here can be medical, so it goes in sessionStorage and never in the URL,
 * where it would end up in server logs and browser history. The booking form picks it up.
 */
export const intakeKey = (app: AppKey) => `kilter:intake:${app}`;

export function FinderBar({ app, note, category, cta, empty }: { app: AppKey; note: string; category: string | null; cta: string; empty: string }) {
  const router = useRouter();
  return (
    <div className="finder-bar">
      <p aria-live="polite">{note || empty}</p>
      <button
        type="button"
        className="btn"
        onClick={() => {
          if (note) sessionStorage.setItem(intakeKey(app), note);
          else sessionStorage.removeItem(intakeKey(app));
          router.push(`/${app}/find${category ? `?category=${category}` : ""}`);
        }}
      >
        {cta}
      </button>
    </div>
  );
}

export function Chips<T extends string>({ label, options, value, onPick }: { label: string; options: readonly { key: T; label: string }[]; value: T | null; onPick: (v: T) => void }) {
  const t = useT();
  return (
    <fieldset className="chips">
      <legend>{label}</legend>
      {options.map((o) => (
        <button key={o.key} type="button" className="chip" aria-pressed={value === o.key} onClick={() => onPick(o.key)}>{t(o.label)}</button>
      ))}
    </fieldset>
  );
}

export const pressable = (on: () => void) => ({
  role: "button" as const,
  tabIndex: 0,
  onClick: on,
  onKeyDown: (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      on();
    }
  },
});
