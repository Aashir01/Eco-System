"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { FormState } from "@/lib/form";
import { useT } from "./i18n";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/** Keeps what was typed when the server sends an error back. React clears the form otherwise. */
export function ActionForm({ action, submit, children, className = "form", tone = "btn", clears }: { action: Action; submit: string; children?: React.ReactNode; className?: string; tone?: string; clears?: boolean }) {
  const t = useT();
  const [state, dispatch, busy] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  // Ready for the next person once this one is saved.
  useEffect(() => { if (clears && state?.ok) form.current?.reset(); }, [clears, state]);
  return (
    <form
      ref={form}
      action={dispatch}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      {children}
      <div className="form-end">
        <button className={tone} disabled={busy}>{busy ? t("One moment…") : submit}</button>
        <Said state={state} />
      </div>
    </form>
  );
}

export function Said({ state }: { state: FormState }) {
  return (
    <p className={`said ${state?.error ? "said-error" : ""}`} role={state?.error ? "alert" : "status"}>
      {state?.error ?? state?.ok ?? ""}
    </p>
  );
}

/** A button that runs an action, asking once more first when it can't be undone. */
export function ActButton({ act, label, sure, tone = "btn btn-quiet" }: { act: () => Promise<FormState>; label: string; sure?: string; tone?: string }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<FormState>(null);
  const [busy, go] = useTransition();
  const run = () => go(async () => { setState(await act()); setAsking(false); });
  if (asking) {
    return (
      <span className="sure" role="group" aria-label={sure}>
        <span>{sure}</span>
        <button type="button" className="btn btn-danger" disabled={busy} onClick={run}>{busy ? t("One moment…") : t("Yes, {what}", { what: label.toLowerCase() })}</button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setAsking(false)}>{t("Keep it")}</button>
      </span>
    );
  }
  return (
    <>
      <button type="button" className={tone} disabled={busy} onClick={() => (sure ? setAsking(true) : run())}>{busy ? t("One moment…") : label}</button>
      {state?.error && <Said state={state} />}
    </>
  );
}

export function Tabs({ items, label }: { items: { href: string; label: string; badge?: number; deep?: boolean }[]; label: string }) {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label={label}>
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={path === i.href || (i.deep && path.startsWith(`${i.href}/`)) ? "page" : undefined}>
          {i.label}{i.badge ? <span className="badge">{i.badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function RatingInput() {
  const t = useT();
  const [v, setV] = useState(5);
  return (
    <fieldset className="rating">
      <legend>{t("How was it?")}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} data-on={n <= v || undefined}>
          <input type="radio" name="rating" value={n} checked={v === n} onChange={() => setV(n)} />
          <svg viewBox="0 0 20 20" width="34" height="34" aria-hidden="true"><path d="M10 1.5l2.6 5.500 6 .8-4.400 4.200 1.100 6L10 15.100 4.700 18l1.100-6L1.400 7.800l6-.8z" /></svg>
          <span className="sr">{t("{n} out of 5", { n })}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Prefill({ email, password, label }: { email: string; password: string; label: string }) {
  return (
    <button type="button" className="chip" onClick={() => {
      const set = (id: string, v: string) => { (document.getElementById(id) as HTMLInputElement).value = v; };
      set("email", email);
      set("password", password);
    }}>{label}</button>
  );
}

/** Picks the visitor's own time zone and leaves the server's list alone. */
export function ZoneSelect({ zones }: { zones: string[] }) {
  const t = useT();
  const [v, setV] = useState("");
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setV((cur) => cur || (zones.includes(here) ? here : ""));
  }, [zones]);
  return (
    <select id="timezone" name="timezone" value={v} onChange={(e) => setV(e.target.value)} required>
      <option value="" disabled>{t("Choose…")}</option>
      {zones.map((z) => <option key={z}>{z}</option>)}
    </select>
  );
}
