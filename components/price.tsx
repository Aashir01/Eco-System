"use client";
import { useOptimistic, useTransition } from "react";
import { setCurrency } from "@/app/actions/currency";
import { about, CURRENCY_GROUPS, money, type View } from "@/lib/currency";
import { useT } from "./i18n";

/** The price in the visitor's currency. A converted one always says "about". */
export function Price({ cents, currency, view }: { cents: number; currency: string; view: View }) {
  const t = useT();
  const guide = about(cents, currency, view);
  return <>{!cents ? t("Free") : guide ? t("about {price}", { price: guide }) : money(cents, currency)}</>;
}

/** What is really charged, for where money changes hands: "£145" and then "about Rs 51,100". */
export function Charge({ cents, currency, view }: { cents: number; currency: string; view: View }) {
  const t = useT();
  const guide = about(cents, currency, view);
  return <>{cents ? money(cents, currency) : t("Free")}{guide && <small className="guide-price">{t("about {price}", { price: guide })}</small>}</>;
}

export function CurrencyPicker({ value }: { value: string }) {
  const t = useT();
  const [busy, go] = useTransition();
  const [shown, show] = useOptimistic(value);
  return (
    <span className="cur" aria-busy={busy}>
      <span aria-hidden="true">{shown}</span>
      <select id="currency-view" aria-label={t("Show prices in")} value={shown}
        onChange={(e) => { const code = e.target.value; go(async () => { show(code); await setCurrency(code); }); }}>
        {CURRENCY_GROUPS.map((g) => <optgroup key={g.label} label={t(g.label)}>{g.items.map(([code, name]) => <option key={code} value={code}>{code} {t(name)}</option>)}</optgroup>)}
      </select>
    </span>
  );
}
