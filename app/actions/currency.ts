"use server";
import { cookies } from "next/headers";
import { CURRENCIES } from "@/lib/currency";
import { CURRENCY_COOKIE } from "@/lib/rates";

/** Setting the cookie re-renders the page the visitor is on. */
export async function setCurrency(code: string) {
  if (!CURRENCIES.includes(code)) return;
  (await cookies()).set(CURRENCY_COOKIE, code, {
    path: "/", maxAge: 365 * 86400, sameSite: "lax", httpOnly: true,
    secure: (process.env.APP_URL ?? "").startsWith("https://"), domain: process.env.COOKIE_DOMAIN || undefined,
  });
}
