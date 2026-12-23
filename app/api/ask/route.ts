import { NextResponse, type NextRequest } from "next/server";
import { ask, openChat, streamed } from "@/lib/assistant/chat";
import { assistantReady } from "@/lib/assistant/model";
import type { Ctx } from "@/lib/assistant/tools";
import { clientIp, tooMany } from "@/lib/auth";
import { one } from "@/lib/db";
import { FormError, isUuid } from "@/lib/form";
import type { Business } from "@/lib/types";

export const maxDuration = 300;

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Questions from customers. It can only read what's already public, plus the documents the owner opened up. */
export async function POST(req: NextRequest) {
  const o = (await req.json().catch(() => null)) as { slug?: unknown; text?: unknown; chat?: unknown } | null;
  const biz = typeof o?.slug === "string" ? await one<Business>("select * from businesses where slug = $1 and status = 'live' and ask_public", [o.slug]) : undefined;
  if (!o || !biz || !assistantReady()) return no("Questions aren't open here.", 404);
  const text = typeof o.text === "string" ? o.text.trim() : "";
  if (!text) return no("Type a question first.");
  if (text.length > 500) return no("That's too long. Keep it under 500 characters.");
  if (await tooMany(`ask:${await clientIp()}`, 20, 60)) return no("That's a lot of questions in an hour. Try again later.", 429);
  const c: Ctx = { biz, role: null, kind: "public" };
  try {
    const chat = await openChat(c, { chatId: isUuid(o.chat) ? o.chat : undefined, userId: null, text });
    return streamed(await ask(c, chat, text), [{ t: "chat", id: chat.id }]);
  } catch (e) {
    if (e instanceof FormError) return no(e.message);
    throw e;
  }
}
