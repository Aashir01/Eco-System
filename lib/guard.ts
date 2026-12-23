import "server-only";
import type { FormState } from "./form";
import { tell, ToldError, type Msg } from "./i18n/core";
import { getT } from "./i18n/server";

export type Said = { ok?: string | Msg; error?: string | Msg } | null;

/** Turns results and expected errors into a message in the person's language. Redirects and real faults pass through. */
export async function guard(fn: () => Promise<Said>): Promise<FormState> {
  let out: Said;
  try {
    out = await fn();
  } catch (e) {
    if (!(e instanceof ToldError)) throw e;
    out = { error: e.msg };
  }
  if (!out) return null;
  const t = await getT();
  return { ...(out.ok && { ok: tell(t, out.ok) }), ...(out.error && { error: tell(t, out.error) }) };
}
