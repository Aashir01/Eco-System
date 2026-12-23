import { NextResponse, type NextRequest } from "next/server";
import { ask, decide, openChat, streamed } from "@/lib/assistant/chat";
import { assistantReady } from "@/lib/assistant/model";
import type { Ctx } from "@/lib/assistant/tools";
import { currentUser, deskRole, tooMany } from "@/lib/auth";
import { one } from "@/lib/db";
import { FormError, isUuid } from "@/lib/form";
import type { Business } from "@/lib/types";

export const maxDuration = 300;

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** {slug, text, chat?} asks a question. {slug, chat, call, yes} answers a Confirm button. */
export async function POST(req: NextRequest) {
  const o = (await req.json().catch(() => null)) as { slug?: unknown; text?: unknown; chat?: unknown; call?: unknown; yes?: unknown } | null;
  const user = await currentUser();
  if (!user) return no("You've been signed out. Sign in again.", 401);
  const biz = typeof o?.slug === "string" ? await one<Business>("select * from businesses where slug = $1", [o.slug]) : undefined;
  const role = biz && (await deskRole(user, biz));
  if (!o || !biz || !role) return no("That desk isn't yours.", 404);
  if (!assistantReady()) return no("The assistant isn't switched on yet.", 503);
  const c: Ctx = { biz, role, kind: "desk" };
  const chatId = isUuid(o.chat) ? o.chat : undefined;
  try {
    if (o.call !== undefined) {
      if (!chatId || !isUuid(o.call) || typeof o.yes !== "boolean") return no("That button doesn't work any more. Reload the page.");
      const { card, next } = await decide(c, await openChat(c, { chatId, userId: user.id, text: "" }), o.call, o.yes, user.id);
      return streamed(next ?? (async () => {}), [{ t: "card", card }]);
    }
    const text = typeof o.text === "string" ? o.text.trim() : "";
    if (!text) return no("Type a question first.");
    if (text.length > 4000) return no("That's too long. Keep it under 4,000 characters, or save it as a document.");
    if (await tooMany(`assistant:${user.id}`, 60, 60)) return no("That's a lot of questions in an hour. Take a short break.", 429);
    const chat = await openChat(c, { chatId, userId: user.id, text });
    return streamed(await ask(c, chat, text), [{ t: "chat", id: chat.id }]);
  } catch (e) {
    if (e instanceof FormError) return no(e.message);
    throw e;
  }
}
