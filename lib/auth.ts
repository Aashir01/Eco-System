import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { one, q } from "./db";
import type { Business, User } from "./types";

const COOKIE = "kilter_session";
const DAYS = 30;

export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function startSession(userId: string) {
  const token = newToken();
  const expires = new Date(Date.now() + DAYS * 864e5);
  await q("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [
    sha(token),
    userId,
    expires.toISOString(),
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
    domain: process.env.COOKIE_DOMAIN || undefined, // ".kilter.example" shares one login across every app
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q("delete from sessions where token_hash = $1", [sha(token)]);
  jar.set(COOKIE, "", { path: "/", domain: process.env.COOKIE_DOMAIN || undefined, maxAge: 0 });
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return (
    (await one<User>(
      `select u.id, u.email, u.name, u.phone, u.role from sessions s join users u on u.id = s.user_id
       where s.token_hash = $1 and s.expires_at > now()`,
      [sha(token)],
    )) ?? null
  );
});

export async function requireUser(next: string): Promise<User> {
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return user;
}

export type DeskRole = "owner" | "reception";

/** How this person may work at the business, if at all. A platform admin counts as the owner. */
export async function deskRole(user: User | null, biz: Business): Promise<DeskRole | null> {
  if (!user) return null;
  if (user.id === biz.owner_id || user.role === "admin") return "owner";
  return (await one("select 1 from members where business_id = $1 and user_id = $2", [biz.id, user.id])) ? "reception" : null;
}

/** The business, if this person may work there. Anyone else gets a 404, which gives nothing away. */
export async function requireBusiness(slug: string, need: DeskRole = "reception"): Promise<{ user: User; biz: Business; role: DeskRole }> {
  const user = await requireUser(`/desk/${slug}`);
  const biz = await one<Business>("select * from businesses where slug = $1", [slug]);
  const role = biz && (await deskRole(user, biz));
  if (!biz || !role || (need === "owner" && role !== "owner")) notFound();
  return { user, biz, role };
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser("/admin");
  if (user.role !== "admin") notFound();
  return user;
}

/** True when the key has been used too often lately. Counts this use. */
export async function tooMany(key: string, limit: number, minutes: number) {
  await q("delete from attempts where at < now() - interval '1 day'");
  await q("insert into attempts (key) values ($1)", [key]);
  const row = await one<{ n: number }>(
    "select count(*)::int as n from attempts where key = $1 and at > now() - make_interval(mins => $2::int)",
    [key, minutes],
  );
  return row!.n > limit;
}

export async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

/** Only same-site paths survive, so ?next= can't send anyone elsewhere. */
export function safeNext(v: unknown, fallback = "/account") {
  return typeof v === "string" && /^\/(?![/\\])[^\s\\]*$/.test(v) ? v : fallback;
}
