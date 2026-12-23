"use server";
import { redirect } from "next/navigation";
import { clientIp, endSession, newToken, safeNext, sha, startSession, tooMany } from "@/lib/auth";
import { isDuplicate, one, q } from "@/lib/db";
import { email, FormError, guard, password, text, type FormState } from "@/lib/form";
import { baseUrl, mail } from "@/lib/mail";
import { checkPassword, DUMMY_HASH, hashPassword } from "@/lib/password";

const SLOW = "Too many tries. Wait a few minutes and try again.";

export async function join(_: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const data = { name: text(fd, "name", "Your name"), email: email(fd), phone: text(fd, "phone", "Phone", { max: 40, required: false }), password: password(fd) };
    if (await tooMany(`join:${await clientIp()}`, 10, 60)) throw new FormError(SLOW);
    let id: string;
    try {
      const row = await one<{ id: string }>(
        "insert into users (email, name, phone, password_hash) values ($1, $2, $3, $4) returning id",
        [data.email, data.name, data.phone, await hashPassword(data.password)],
      );
      id = row!.id;
    } catch (e) {
      if (isDuplicate(e)) throw new FormError("There's already an account with that email. Sign in instead.");
      throw e;
    }
    await startSession(id);
    redirect(safeNext(fd.get("next")));
  });
}

export async function signin(_: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const mailAddr = email(fd);
    if ((await tooMany(`in:${mailAddr}`, 10, 15)) || (await tooMany(`in:${await clientIp()}`, 50, 15))) throw new FormError(SLOW);
    const user = await one<{ id: string; password_hash: string }>("select id, password_hash from users where lower(email) = $1", [mailAddr]);
    const ok = await checkPassword(String(fd.get("password") ?? "").slice(0, 200), user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new FormError("That email and password don't match.");
    await startSession(user.id);
    redirect(safeNext(fd.get("next")));
  });
}

export async function signout() {
  await endSession();
  redirect("/");
}

export async function forgot(_: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const addr = email(fd);
    if ((await tooMany(`forgot:${addr}`, 3, 60)) || (await tooMany(`forgot:${await clientIp()}`, 20, 60))) throw new FormError(SLOW);
    const user = await one<{ id: string }>("select id from users where lower(email) = $1", [addr]);
    if (user) {
      const token = newToken();
      await q("insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [sha(token), user.id]);
      await mail(addr, "Set a new Kilter password", `Open this link within an hour to choose a new password:\n\n${baseUrl()}/reset/${token}\n\nIf you didn't ask for this, ignore it. Your password hasn't changed.`);
    }
    return { ok: "If that email has an account, a link is on its way. It works for one hour." };
  });
}

export async function reset(token: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const hash = await hashPassword(password(fd));
    const row = await one<{ user_id: string }>("delete from password_resets where token_hash = $1 and expires_at > now() returning user_id", [sha(String(token))]);
    if (!row) throw new FormError("That link has expired or was already used. Ask for a new one.");
    await q("update users set password_hash = $2 where id = $1", [row.user_id, hash]);
    await q("delete from sessions where user_id = $1", [row.user_id]); // sign out everywhere
    await startSession(row.user_id);
    redirect("/account");
  });
}
