/**
 * Text is written in English where it's used, as t("You're booked"). The English is also the key, so a missing
 * translation shows English and never a code. Add "##something" to a key when one English word needs two translations.
 */
export const LANGS = {
  en: { name: "English", dir: "ltr", locale: "en-GB" },
  ur: { name: "اردو", dir: "rtl", locale: "ur" },
} as const;
export type Lang = keyof typeof LANGS;
export const isLang = (v: unknown): v is Lang => typeof v === "string" && Object.hasOwn(LANGS, v);

export type Vars = Record<string, string | number>;
export type Words = Record<string, string>;
export type T = { (en: string, vars?: Vars): string; lang: Lang; raw: (en: string) => string };

/** Keeps a phone number, link or Latin name reading left to right inside a right-to-left sentence. */
export const isolate = (s: string) => `\u2068${s}\u2069`;
const MIXED = /[A-Za-z+(]|\d[\s\-–/.]\d/;

export const fill = (s: string, vars: Vars | undefined, lang: Lang) =>
  vars
    ? s.replace(/\{(\w+)\}/g, (all, k: string) => {
        const v = vars[k];
        if (v === undefined) return all;
        return typeof v === "string" && LANGS[lang].dir === "rtl" && MIXED.test(v) && !v.startsWith("http") ? isolate(v) : String(v);
      })
    : s;

export function translator(lang: Lang, words: Words = {}): T {
  const raw = (en: string) => (Object.hasOwn(words, en) ? words[en] : en.replace(/##.*$/, ""));
  return Object.assign((en: string, vars?: Vars) => fill(raw(en), vars, lang), { lang, raw });
}
export const english = translator("en");

/** Marks text that sits in a list or a constant and is translated later, where it's shown. */
export const mark = (s: string) => s;

/** Text that isn't in anyone's language yet: an error or a result that knows its words but not its reader. */
export type Msg = { key: string; vars?: Vars };
export const msg = (key: string, vars?: Vars): Msg => ({ key, vars });

/** `label` is the one value that is itself a word from the app, such as the name of a form field. */
export const tell = (t: T, m: string | Msg) =>
  typeof m === "string" ? t(m) : t(m.key, typeof m.vars?.label === "string" ? { ...m.vars, label: t(m.vars.label) } : m.vars);

/** An error whose message is safe to show. The message itself is in English, for logs and for the assistant. */
export class ToldError extends Error {
  msg: Msg;
  constructor(key: string, vars?: Vars) {
    super(tell(english, { key, vars }));
    this.msg = { key, vars };
  }
}

/** plural(t, 3, "{n} visit", "{n} visits") */
export const plural = (t: T, n: number, one: string, many: string, vars?: Vars) => t(n === 1 ? one : many, { n, ...vars });
