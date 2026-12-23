import { NextResponse, type NextRequest } from "next/server";
import { ask, decide, openChat, streamed } from "@/lib/assistant/chat";
import { assistantReady } from "@/lib/assistant/model";
import type { Ctx } from "@/lib/assistant/tools";
import { currentUser, deskRole, tooMany } from "@/lib/auth";
import { one } from "@/lib/db";
import { FormError, isUuid } from "@/lib/form";
import { mark, tell } from "@/lib/i18n/core";
import { getT } from "@/lib/i18n/server";
import type { Business } from "@/lib/types";

export const maxDuration = 300;

const no = async (error: string, status = 400) => NextResponse.json({ error: (await getT())(error) }, { status });

/** {slug, text, chat?} asks a question. {slug, chat, call, yes} answers a Confirm button. */
export async function POST(req: NextRequest) {
  const o = (await req.json().catch(() => null)) as { slug?: unknown; text?: unknown; chat?: unknown; call?: unknown; yes?: unknown } | null;
  const user = await currentUser();
  if (!user) return no(mark("You've been signed out. Sign in again."), 401);
  const biz = typeof o?.slug === "string" ? await one<Business>("select * from businesses where slug = $1", [o.slug]) : undefined;
  const role = biz && (await deskRole(user, biz));
  if (!o || !biz || !role) return no(mark("That desk isn't yours."), 404);
  if (!assistantReady()) return no(mark("The assistant isn't switched on yet."), 503);
  const c: Ctx = { biz, role, kind: "desk", t: await getT() };
  const chatId = isUuid(o.chat) ? o.chat : undefined;
  try {
    if (o.call !== undefined) {
      if (!chatId || !isUuid(o.call) || typeof o.yes !== "boolean") return no(mark("That button doesn't work any more. Reload the page."));
      const { card, next } = await decide(c, await openChat(c, { chatId, userId: user.id, text: "" }), o.call, o.yes, user.id);
      return streamed(c, next ?? (async () => {}), [{ t: "card", card }]);
    }
    const text = typeof o.text === "string" ? o.text.trim() : "";
    if (!text) return no(mark("Type a question first."));
    if (text.length > 4000) return no(mark("That's too long. Keep it under 4,000 characters, or save it as a document."));
    if (await tooMany(`assistant:${user.id}`, 60, 60)) return no(mark("That's a lot of questions in an hour. Take a short break."), 429);
    const chat = await openChat(c, { chatId, userId: user.id, text });
    return streamed(c, await ask(c, chat, text), [{ t: "chat", id: chat.id }]);
  } catch (e) {
    if (e instanceof FormError) return NextResponse.json({ error: tell(c.t, e.msg) }, { status: 400 });
    throw e;
  }
}
