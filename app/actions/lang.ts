"use server";
import { currentUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { isLang } from "@/lib/i18n/core";
import { keepLang } from "@/lib/i18n/server";

/** Setting the cookie re-renders the page. Someone signed in gets their emails in this language too. */
export async function setLang(lang: string) {
  if (!isLang(lang)) return;
  await keepLang(lang);
  const user = await currentUser();
  if (user) await q("update users set lang = $2 where id = $1", [user.id, lang]);
}
