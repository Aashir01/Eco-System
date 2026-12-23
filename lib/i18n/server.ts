import "server-only";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { isLang, translator, type Lang, type T } from "./core";
import { client } from "./ur.client";
import { server } from "./ur.server";

export const LANG_COOKIE = "kilter_lang";
const WORDS: Record<Lang, Record<string, string>> = { en: {}, ur: { ...server, ...client } };

export const tFor = (lang: unknown): T => (isLang(lang) ? translator(lang, WORDS[lang]) : translator("en"));

/** The language someone chose. Before they choose, a phone set to Urdu gets Urdu. */
export const getLang = cache(async (): Promise<Lang> => {
  const picked = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(picked)) return picked;
  return /^\s*ur\b/i.test((await headers()).get("accept-language") ?? "") ? "ur" : "en";
});
export const getT = cache(async (): Promise<T> => tFor(await getLang()));

export async function keepLang(lang: Lang) {
  (await cookies()).set(LANG_COOKIE, lang, {
    path: "/", maxAge: 365 * 86400, sameSite: "lax", httpOnly: true,
    secure: (process.env.APP_URL ?? "").startsWith("https://"), domain: process.env.COOKIE_DOMAIN || undefined,
  });
}

/** For pages whose title is a fixed phrase: export const generateMetadata = titled("Sign in"). */
export const titled = (title: string, rest: Metadata = {}) => async (): Promise<Metadata> => ({ ...rest, title: (await getT())(title) });
