"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CardView, Event, Item } from "@/lib/assistant/chat";
import { useT } from "./i18n";
import { mark } from "@/lib/i18n/core";

/** Shared by the desk assistant and the question box on public pages. Reads one event per line as the answer is written. */
function useChat(url: string, slug: string, start: Item[], chatId?: string) {
  const t = useT();
  const [items, setItems] = useState(start);
  const [chat, setChat] = useState(chatId);
  const [doing, setDoing] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function send(body: Record<string, unknown>, mine?: string): Promise<boolean> {
    setError("");
    setDoing(t("Thinking"));
    if (mine) setItems((x) => [...x, { kind: "me", text: mine }]);
    let open = false; // whether the last bubble is still being written
    const on = (e: Event) => {
      if (e.t === "chat") return setChat(e.id);
      if (e.t === "error") return setError(e.message);
      if (e.t === "doing") { open = false; return setDoing(e.label); }
      if (e.t === "text") {
        const fresh = !open;
        open = true;
        setDoing(t("Writing"));
        return setItems((x) => {
          const last = x.at(-1);
          return !fresh && last?.kind === "it" ? [...x.slice(0, -1), { ...last, text: last.text + e.d }] : [...x, { kind: "it", text: e.d, sources: [] }];
        });
      }
      if (e.t === "drop") { if (open) setItems((x) => (x.at(-1)?.kind === "it" ? x.slice(0, -1) : x)); open = false; return; }
      if (e.t === "sources") return setItems((x) => { const last = x.at(-1); return last?.kind === "it" ? [...x.slice(0, -1), { ...last, sources: e.titles }] : x; });
      open = false;
      setItems((x) => (x.some((i) => i.kind === "card" && i.card.id === e.card.id) ? x.map((i) => (i.kind === "card" && i.card.id === e.card.id ? { kind: "card", card: e.card } : i)) : [...x, { kind: "card", card: e.card }]));
    };
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, chat, ...body }) });
      if (!res.ok || !res.body) {
        const why = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
        setError(why ?? t("That didn't go through. Try again."));
        if (mine) setItems((x) => x.slice(0, -1));
        return false;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let rest = ""; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const l of lines) if (l) on(JSON.parse(l) as Event);
      }
      return true;
    } catch (e) {
      console.error(e);
      setError(t("The connection dropped. Reload the page to see how far it got."));
      return true;
    } finally {
      setDoing(null);
    }
  }
  return { items, setItems, chat, doing, error, send };
}

function Ask({ busy, onAsk, label, max, placeholder }: { busy: boolean; onAsk: (text: string) => Promise<boolean>; label: string; max: number; placeholder: string }) {
  const t = useT();
  const [text, setText] = useState("");
  const go = async () => {
    const words = text.trim();
    if (!words || busy) return;
    setText("");
    if (!(await onAsk(words))) setText(words);
  };
  return (
    <form className="ask" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <textarea aria-label={label} dir="auto" rows={2} maxLength={max} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void go(); } }} />
      <button className="btn" disabled={busy || !text.trim()}>{t("Ask")}</button>
    </form>
  );
}

function Said({ item }: { item: Extract<Item, { kind: "me" | "it" }> }) {
  const t = useT();
  return (
    <li className={`says says-${item.kind}`}>
      <span className="sr">{item.kind === "me" ? t("You:") : t("Assistant:")}</span>
      <p dir="auto">{item.text}</p>
      {item.kind === "it" && item.sources.length > 0 && <small>{t("From {names}", { names: item.sources.join(", ") })}</small>}
    </li>
  );
}

const STATE = { running: mark("Working on it"), done: mark("Done"), failed: mark("Didn't go through"), declined: mark("You said no") };

function Card({ card, busy, onAnswer }: { card: CardView; busy: boolean; onAnswer: (yes: boolean) => void }) {
  const t = useT();
  return (
    <li className={`ask-card ask-card-${card.state}`}>
      <p dir="auto">{card.summary}</p>
      {card.state === "pending" ? (
        <div className="row"><button type="button" className="btn" disabled={busy} onClick={() => onAnswer(true)}>{t("Confirm")}</button><button type="button" className="btn btn-quiet" disabled={busy} onClick={() => onAnswer(false)}>{t("No")}</button></div>
      ) : <p className="ask-card-state"><b>{t(STATE[card.state])}{t(". ").trim()}</b> {card.said}</p>}
    </li>
  );
}

type Shown = { slug: string; start: Item[]; chatId?: string; ideas: string[]; closed?: string };

/** Starts clean when another chat is opened, but not when a new chat only just got its id: an answer may still be on its way. */
export function Assistant(p: Shown) {
  const [made, setMade] = useState<string>();
  const [at, setAt] = useState({ id: p.chatId, n: 0 });
  if (p.chatId !== at.id) {
    const same = !at.id && p.chatId === made;
    setAt({ id: p.chatId, n: same ? at.n : at.n + 1 });
    if (!same) setMade(undefined);
  }
  return <DeskChat key={at.n} {...p} onMade={setMade} />;
}

function DeskChat({ slug, start, chatId, ideas, closed, onMade }: Shown & { onMade: (id: string) => void }) {
  const t = useT();
  const router = useRouter();
  const { items, setItems, chat, doing, error, send } = useChat("/api/assistant", slug, start, chatId);
  const end = useRef<HTMLDivElement>(null);
  const busy = doing !== null;
  useEffect(() => { if (items.length) end.current?.scrollIntoView({ block: "nearest" }); }, [items, doing]);
  // Keeps the chat in the address, so a refresh or the back button brings it back.
  useEffect(() => {
    if (!chat || chat === chatId) return;
    onMade(chat);
    window.history.replaceState(null, "", `/desk/${slug}/assistant?chat=${chat}`);
  }, [chat, chatId, slug, onMade]);

  const ask = async (text: string) => {
    // Writing something else instead of answering a card counts as a no.
    setItems((x) => x.map((i) => (i.kind === "card" && i.card.state === "pending" ? { kind: "card", card: { ...i.card, state: "declined" } } : i)));
    const ok = await send({ text }, text);
    router.refresh();
    return ok;
  };
  const answer = async (id: string, yes: boolean) => { await send({ call: id, yes }); router.refresh(); };

  return (
    <div className="chat">
      {items.length === 0 && !closed && (
        <div className="chat-start">
          <p>{t("Ask about your diary, your numbers or anything in your documents. It can also prepare a booking, a move or a price change for you to confirm.")}</p>
          <div className="chips-list">{ideas.map((i) => <button key={i} type="button" className="chip" disabled={busy} onClick={() => ask(i)}>{i}</button>)}</div>
        </div>
      )}
      <ol className="says-list" aria-live="polite">
        {items.map((i, n) => (i.kind === "card" ? <Card key={i.card.id} card={i.card} busy={busy} onAnswer={(yes) => answer(i.card.id, yes)} /> : <Said key={n} item={i} />))}
      </ol>
      <p className="doing" role="status">{doing && `${doing}…`}</p>
      {error && <p className="said said-error" role="alert">{error}</p>}
      <div ref={end} className="chat-end" />
      {closed ? <p className="notice">{closed} <Link href={`/desk/${slug}/assistant`}>{t("Start a new chat")}</Link></p>
        : <Ask busy={busy} onAsk={ask} label={t("Your question")} max={4000} placeholder={t("Who's coming in tomorrow afternoon?")} />}
    </div>
  );
}

export function PublicAsk({ slug, name }: { slug: string; name: string }) {
  const t = useT();
  const { items, doing, error, send } = useChat("/api/ask", slug, []);
  return (
    <section className="public-ask" aria-label={t("Ask about {name}", { name })}>
      <h2>{t("Ask about {name}", { name })}</h2>
      <p className="soft">{t("An AI answers from what {name} has published. It can be wrong and it can't give medical advice, so leave out private details.", { name })}</p>
      <ol className="says-list" aria-live="polite">{items.map((i, n) => i.kind !== "card" && <Said key={n} item={i} />)}</ol>
      <p className="doing" role="status">{doing && `${doing}…`}</p>
      {error && <p className="said said-error" role="alert">{error}</p>}
      <Ask busy={doing !== null} onAsk={(text) => send({ text }, text)} label={t("Your question")} max={500} placeholder={t("Is there parking? Do you take walk-ins?")} />
    </section>
  );
}
