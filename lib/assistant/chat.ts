import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { DateTime } from "luxon";
import { APPS, PLANS } from "../apps";
import { planOf } from "../plans";
import type { DeskRole } from "../auth";

import { one, q } from "../db";
import { FormError } from "../form";
import { tell, ToldError } from "../i18n/core";
import type { Business } from "../types";
import { claude, MODEL, sorry } from "./model";
import { promptFor, versionOf } from "./prompt";
import { definitions, TOOLS, type Ctx, type Kind } from "./tools";
import { type T } from "../i18n/core";

type Param = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlockParam;
type Result = Anthropic.Beta.BetaToolResultBlockParam;

export type Chat = { id: string; business_id: string; user_id: string | null; kind: Kind; title: string; version: string; questions: number };
export type CallState = "pending" | "running" | "done" | "failed" | "declined";
export type CardView = { id: string; summary: string; state: CallState; said: string };
type CallRow = { id: string; tool_use_id: string; tool: string; input: unknown; summary: string | null; state: CallState; result: Result | null };

export type Item =
  | { kind: "me"; text: string }
  | { kind: "it"; text: string; sources: string[] }
  | { kind: "card"; card: CardView };

export type Event =
  | { t: "chat"; id: string }
  | { t: "text"; d: string }
  | { t: "drop" } // forget the words since the last tool: that answer is being written again
  | { t: "doing"; label: string }
  | { t: "sources"; titles: string[] }
  | { t: "card"; card: CardView }
  | { t: "error"; message: string };
export type Emit = (e: Event) => void;

const ROUNDS = 10; // model calls per question
const MAX_QUESTIONS: Record<Kind, number> = { desk: 40, public: 12 }; // per chat, which keeps the cost of each one down

const system = (c: Ctx) => {
  const now = DateTime.now().setZone(c.biz.timezone).setLocale("en-GB");
  const who = c.kind === "public" ? "The person is a customer on the public page." : c.role === "owner" ? "The person is the owner." : "The person works at the front desk. They can't see income or change prices, services, documents or time off.";
  const reads = c.t.lang === "en" ? "" : ` They have the app set to ${{ ur: "Urdu" }[c.t.lang]}.`;
  return `This app adds the following to each question. The business is ${JSON.stringify(c.biz.name)}, a ${APPS[c.biz.app].place} in ${JSON.stringify(c.biz.city)} that charges in ${c.biz.currency}. It's now ${now.toFormat("cccc d LLLL yyyy, HH:mm")} there (${now.toISODate()}). ${who}${reads}${c.kind === "public" && APPS[c.biz.app].urgent ? ` The advice for emergencies in this trade: ${APPS[c.biz.app].urgent}` : ""}`;
};

const add = (chat: Chat, role: Param["role"], content: unknown) =>
  q("insert into chat_messages (chat_id, role, content) values ($1, $2, $3::text::jsonb)", [chat.id, role, JSON.stringify(content)]);
const history = async (chat: Chat) =>
  (await q<{ role: string; content: unknown }>("select role, content from chat_messages where chat_id = $1 order by id", [chat.id])) as Param[];
const calls = (chatId: string) => q<CallRow>("select * from chat_calls where chat_id = $1 order by created_at", [chatId]);
const toolUses = (m: Param | undefined) =>
  m?.role === "assistant" && Array.isArray(m.content) ? m.content.filter((b): b is Anthropic.Beta.BetaToolUseBlockParam => b.type === "tool_use") : [];

const saidOf = (r: Result | null) => (typeof r?.content === "string" ? r.content : "");
const card = (r: CallRow): CardView => ({ id: r.id, summary: r.summary!, state: r.state, said: r.state === "done" || r.state === "failed" ? saidOf(r.result) : "" });

/* ---------- allowance ---------- */

/** Customers can use at most half of the plan's questions, so a busy public page can't lock the owner out. */
export const allowance = (biz: Business, kind: Kind) => { const { asks } = PLANS[planOf(biz)]; return kind === "public" ? Math.floor(asks / 2) : asks; };

export async function usedThisMonth(bizId: string) {
  return (await one<{ n: number }>("select coalesce(sum(questions), 0)::int as n from assistant_usage where business_id = $1 and month = date_trunc('month', now())::date", [bizId]))!.n;
}

async function takeQuestion(biz: Business, kind: Kind) {
  await q("insert into assistant_usage (business_id, month, kind) values ($1, date_trunc('month', now())::date, 'desk'), ($1, date_trunc('month', now())::date, 'public') on conflict do nothing", [biz.id]);
  return !!(await one(
    `update assistant_usage u set questions = questions + 1 where business_id = $1 and month = date_trunc('month', now())::date and kind = $2
       and (select sum(questions) from assistant_usage x where x.business_id = $1 and x.month = u.month) < $3 and ($2 = 'desk' or questions < $4) returning 1 as ok`,
    [biz.id, kind, allowance(biz, "desk"), allowance(biz, kind)]));
}

const spend = (biz: Business, kind: Kind, u: Anthropic.Beta.BetaUsage) =>
  q(`update assistant_usage set input_tokens = input_tokens + $3, cache_read_tokens = cache_read_tokens + $4, cache_write_tokens = cache_write_tokens + $5, output_tokens = output_tokens + $6
     where business_id = $1 and month = date_trunc('month', now())::date and kind = $2`,
    [biz.id, kind, u.input_tokens ?? 0, u.cache_read_input_tokens ?? 0, u.cache_creation_input_tokens ?? 0, u.output_tokens ?? 0]);

/* ---------- one question ---------- */

/** One question at a time per chat, even with two tabs open. A lock left by a crash runs out by itself. */
async function hold<T>(chatId: string, fn: () => Promise<T>): Promise<T> {
  const got = await one("update chats set busy_until = now() + interval '6 minutes', updated_at = now() where id = $1 and (busy_until is null or busy_until < now()) returning id", [chatId]);
  if (!got) throw new FormError("It's still working on your last question.");
  try { return await fn(); } finally { await q("update chats set busy_until = null where id = $1", [chatId]); }
}

export async function openChat(c: Ctx, o: { chatId?: string; userId: string | null; text: string }): Promise<Chat> {
  const version = versionOf(c.kind);
  if (!o.chatId) {
    return (await one<Chat>("insert into chats (business_id, user_id, kind, title, version) values ($1, $2, $3, $4, $5) returning *",
      [c.biz.id, o.userId, c.kind, o.text.replace(/\s+/g, " ").slice(0, 70), version]))!;
  }
  const chat = await one<Chat>("select * from chats where id = $1 and business_id = $2 and kind = $3 and user_id is not distinct from $4", [o.chatId, c.biz.id, c.kind, o.userId]);
  if (!chat) throw new FormError("That chat is gone. Start a new one.");
  if (chat.version !== version) throw new FormError("The assistant has been updated since this chat. Start a new one.");
  if (chat.questions >= MAX_QUESTIONS[chat.kind]) throw new FormError("This chat is getting long. Start a new one.");
  return chat;
}

/** Checks what can be refused before anything streams. Returns the work itself. */
export async function ask(c: Ctx, chat: Chat, text: string): Promise<(emit: Emit) => Promise<void>> {
  if (!(await takeQuestion(c.biz, c.kind))) {
    throw c.kind === "public" ? new FormError("Questions are used up for this month. Call {phone} instead.", { phone: c.biz.phone }) : new FormError("You've used all of this month's questions. They start again on the 1st, or move up a plan for more.");
  }
  return (emit) => hold(chat.id, async () => {
    const results = await settle(chat);
    await add(chat, "user", [...results, { type: "text", text }]);
    await add(chat, "system", system(c));
    await q("update chats set questions = questions + 1 where id = $1", [chat.id]);
    await run(c, chat, emit);
  });
}

/**
 * Leaves the history in a state the next question can follow. Changes nobody confirmed count as declined, and
 * calls cut short by a crash are reported as unknown.
 */
async function settle(chat: Chat): Promise<Result[]> {
  await q("update chat_calls set state = 'declined', decided_at = now() where chat_id = $1 and state = 'pending'", [chat.id]);
  await q("update chat_calls set state = 'failed' where chat_id = $1 and state = 'running'", [chat.id]);
  const last = (await history(chat)).at(-1);
  if (last && last.role !== "assistant") await add(chat, "assistant", [{ type: "text", text: "(No answer. Something went wrong before I could finish.)" }]);
  return resultsFor(chat, toolUses(last), "The person didn't confirm this and wrote something else instead. It wasn't done.");
}

async function resultsFor(chat: Chat, uses: Anthropic.Beta.BetaToolUseBlockParam[], declined: string): Promise<Result[]> {
  if (!uses.length) return [];
  const rows = await calls(chat.id);
  return uses.map((u): Result => {
    const row = rows.find((r) => r.tool_use_id === u.id);
    if (row?.state === "declined") return { type: "tool_result", tool_use_id: u.id, content: declined };
    return row?.result ?? { type: "tool_result", tool_use_id: u.id, is_error: true, content: "This was interrupted, so it isn't known whether it went through. Check before trying again." };
  });
}

/** A person pressed Confirm or No. Runs the change at most once, then lets the model carry on when nothing else is waiting. */
export async function decide(c: Ctx, chat: Chat, callId: string, yes: boolean, userId: string): Promise<{ card: CardView; next: ((emit: Emit) => Promise<void>) | null }> {
  return hold(chat.id, async () => {
    const row = await one<CallRow>(
      "update chat_calls set state = $3, decided_by = $4, decided_at = now() where id = $1 and chat_id = $2 and state = 'pending' returning *", [callId, chat.id, yes ? "running" : "declined", userId]);
    if (!row) throw new FormError("That one has already been answered.");
    if (yes) {
      const out = await attempt(c, row.tool, row.input, "run");
      row.result = { type: "tool_result", tool_use_id: row.tool_use_id, content: out.content, ...(out.failed && { is_error: true }) };
      row.state = out.failed ? "failed" : "done";
      await q("update chat_calls set state = $2, result = $3::text::jsonb where id = $1", [row.id, row.state, JSON.stringify(row.result)]);
    }
    const waiting = await one("select 1 from chat_calls where chat_id = $1 and state = 'pending'", [chat.id]);
    const next = waiting ? null : (emit: Emit) => hold(chat.id, async () => {
      const last = (await history(chat)).at(-1);
      if (!toolUses(last).length) return; // another tab got here first
      await add(chat, "user", await resultsFor(chat, toolUses(last), "The person said no to this. It wasn't done."));
      await run(c, chat, emit);
    });
    return { card: card(row), next };
  });
}

type Outcome = { content: Result["content"]; failed?: boolean };

/** Checks the input and the person's rights every time, then runs one step of a tool. */
async function attempt(c: Ctx, name: string, input: unknown, step: "read" | "check" | "run"): Promise<Outcome> {
  const t = Object.hasOwn(TOOLS[c.kind], name) ? TOOLS[c.kind][name] : undefined;
  const fn = t?.[step];
  if (!t || !fn) return { content: "There's no such tool.", failed: true };
  if (t.owner && c.role !== "owner") return { content: "Only the owner can see or do this. Tell the person to ask them.", failed: true };
  const parsed = t.schema.safeParse(input);
  if (!parsed.success) return { content: `The input wasn't valid: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`, failed: true };
  try {
    return { content: await fn(c, parsed.data) };
  } catch (e) {
    // Someone reads the result of a change on its card. Everything else goes to the model.
    if (e instanceof ToldError) return { content: step === "run" ? tell(c.t, e.msg) : e.message, failed: true };
    console.error(`Assistant tool ${name} failed:`, e);
    return { content: c.t("That didn't work because of a fault in the app."), failed: true };
  }
}

async function run(c: Ctx, chat: Chat, emit: Emit) {
  const say = async (text: string) => { await add(chat, "assistant", [{ type: "text", text }]); emit({ t: "text", d: text }); };
  try {
    for (let round = 0; round < ROUNDS; round++) {
      const m = await turn(c, await history(chat), emit);
      if (m.stop_reason === "refusal") { emit({ t: "drop" }); return await say(c.t("I can't help with that one.")); }
      if (m.stop_reason !== "tool_use" && m.stop_reason !== "end_turn") {
        emit({ t: "drop" });
        return await say(c.t("That answer came out too long and was cut off. Ask for a smaller piece of it."));
      }
      if (!m.content.length) return await say(c.t("I have nothing to add to that."));
      await add(chat, "assistant", m.content);
      const sources = [...new Set(m.content.flatMap((b) => (b.type === "text" ? (b.citations ?? []) : [])).flatMap((x) => (x.type === "search_result_location" && x.title ? [x.title] : [])))];
      if (sources.length) emit({ t: "sources", titles: sources });
      const uses = m.content.filter((b) => b.type === "tool_use");
      if (m.stop_reason === "end_turn" || !uses.length) return;

      let waiting = false;
      await Promise.all(uses.map(async (u) => {
        const t = Object.hasOwn(TOOLS[c.kind], u.name) ? TOOLS[c.kind][u.name] : undefined;
        const changes = !!t?.check;
        if (t) emit({ t: "doing", label: c.t(t.label) });
        const out = await attempt(c, u.name, u.input, changes ? "check" : "read");
        const ready = changes && !out.failed;
        const result: Result | null = ready ? null : { type: "tool_result", tool_use_id: u.id, content: out.content, ...(out.failed && { is_error: true }) };
        const row = (await one<CallRow>(
          "insert into chat_calls (chat_id, tool_use_id, tool, input, summary, state, result) values ($1, $2, $3, $4::text::jsonb, $5, $6, $7::text::jsonb) returning *",
          [chat.id, u.id, u.name, JSON.stringify(u.input ?? {}), ready ? String(out.content) : null, ready ? "pending" : out.failed ? "failed" : "done", result && JSON.stringify(result)]))!;
        if (ready) { waiting = true; emit({ t: "card", card: card(row) }); }
      }));
      if (waiting) return; // the person decides, and decide() picks it up from there
      await add(chat, "user", await resultsFor(chat, uses, ""));
    }
    await say(c.t("I've looked in a lot of places and still don't have an answer. Try asking about one part of it."));
  } catch (e) {
    console.error("Assistant failed:", e);
    emit({ t: "drop" });
    emit({ t: "error", message: c.t(sorry(e)) });
  }
}

/** One model call, streamed. Tool inputs that arrive as broken JSON, or a dropped connection, get two more tries. */
async function turn(c: Ctx, messages: Param[], emit: Emit) {
  for (let tries = 0; ; tries++) {
    try {
      const stream = claude().beta.messages.stream({
        model: MODEL,
        max_tokens: 16_000,
        system: [{ type: "text", text: promptFor(c.kind), cache_control: { type: "ephemeral" } }],
        tools: definitions(c.kind),
        messages,
        output_config: { effort: c.kind === "public" ? "low" : "medium" },
        cache_control: { type: "ephemeral" },
        // If a safety check wrongly stops an ordinary question, another Claude model answers it instead.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
      stream.on("text", (d) => emit({ t: "text", d }));
      const m = await stream.finalMessage();
      await spend(c.biz, c.kind, m.usage);
      return m;
    } catch (e) {
      if (e instanceof Anthropic.APIError || tries >= 2) throw e;
      console.error("Assistant answer was cut off, trying again:", e);
      emit({ t: "drop" });
    }
  }
}

/* ---------- showing a chat ---------- */

export async function itemsOf(chat: Chat): Promise<Item[]> {
  const [msgs, rows] = await Promise.all([history(chat), calls(chat.id)]);
  return msgs.flatMap((m): Item[] => {
    if (m.role === "system" || !Array.isArray(m.content)) return [];
    const blocks = m.content as Block[];
    if (m.role === "user") return blocks.flatMap((b) => (b.type === "text" ? [{ kind: "me" as const, text: b.text }] : []));
    const texts = blocks.filter((b) => b.type === "text");
    const text = texts.map((b) => b.text).join("");
    const sources = [...new Set(texts.flatMap((b) => b.citations ?? []).flatMap((x) => (x.type === "search_result_location" && x.title ? [x.title] : [])))];
    const cards = toolUses(m).flatMap((u) => { const r = rows.find((x) => x.tool_use_id === u.id); return r?.summary ? [{ kind: "card" as const, card: card(r) }] : []; });
    return [...(text.trim() ? [{ kind: "it" as const, text, sources }] : []), ...cards];
  });
}

/** Sends events as one JSON object per line. The work carries on if the person closes the page, and is there when they come back. */
export function streamed(c: Ctx, work: (emit: Emit) => Promise<void>, first: Event[] = []): Response {
  const enc = new TextEncoder();
  let open = true;
  const body = new ReadableStream<Uint8Array>({
    async start(ctl) {
      const emit: Emit = (e) => { if (open) try { ctl.enqueue(enc.encode(JSON.stringify(e) + "\n")); } catch { open = false; } };
      first.forEach(emit);
      try {
        await work(emit);
      } catch (e) {
        if (!(e instanceof FormError)) console.error("Assistant stream failed:", e);
        emit({ t: "error", message: e instanceof FormError ? tell(c.t, e.msg) : c.t("Something went wrong. Try again.") });
      }
      if (open) { open = false; ctl.close(); }
    },
    cancel() { open = false; },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
