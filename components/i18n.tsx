"use client";
import { createContext, useContext, useTransition } from "react";
import { setLang } from "@/app/actions/lang";
import { english, LANGS, type Lang, type T } from "@/lib/i18n/core";

export const Speaks = createContext<T>(english);
export const useT = () => useContext(Speaks);

/** One button per other language, each written in that language. */
export function LangPicker() {
  const t = useT();
  const [busy, go] = useTransition();
  return (Object.keys(LANGS) as Lang[]).filter((l) => l !== t.lang).map((l) => (
    <button key={l} type="button" className="linkish lang-pick" lang={l} dir={LANGS[l].dir} disabled={busy} onClick={() => go(() => setLang(l))}>{LANGS[l].name}</button>
  ));
}
