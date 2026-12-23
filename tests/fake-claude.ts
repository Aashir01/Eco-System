import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Stands in for the Claude API. It checks the rules the real one enforces on a conversation, then streams back whatever
 * the script says, in small pieces like the real one.
 */
export type Reply = { text?: string; cites?: string; tools?: { name: string; input: unknown }[]; stop?: string; status?: number };
export type Body = { model: string; system: unknown; tools: { name: string }[]; messages: { role: string; content: any }[]; [k: string]: unknown };

export const lastText = (b: Body) => b.messages.filter((m) => m.role === "user").flatMap((m) => m.content).filter((c) => c.type === "text").at(-1)?.text as string;
/** The results the newest message brings back, if it answers tool calls. */
export const results = (b: Body) => (b.messages.filter((m) => m.role !== "system").at(-1)!.content as any[]).filter((c) => c.type === "tool_result");

function broken(b: Body, seen: Body[]): string | null {
  for (const [i, m] of b.messages.entries()) {
    const next = b.messages[i + 1];
    if (m.role === "assistant") {
      const ids = m.content.filter((c: any) => c.type === "tool_use").map((c: any) => c.id);
      const got = (next?.content ?? []).filter?.((c: any) => c.type === "tool_result").map((c: any) => c.tool_use_id) ?? [];
      if (ids.length && JSON.stringify([...ids].sort()) !== JSON.stringify([...got].sort())) return "a tool call has no result";
      if (!m.content.length) return "an empty assistant message";
    }
    if (m.role === "system" && b.messages[i - 1]?.role !== "user") return "a system message has to follow a user message";
    if (next && next.role === m.role) return `two ${m.role} messages in a row`;
  }
  if (b.messages.at(-1)!.role === "assistant") return "prefill isn't supported";
  // Two requests are from the same chat when they share a signature: each one is only ever handed out once.
  const signed = (x: Body) => x.messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((c) => c.type === "thinking").map((c) => c.signature as string);
  const mine = new Set(signed(b));
  for (const old of seen.filter((s) => signed(s).some((x) => mine.has(x)))) {
    const n = old.messages.length;
    if (JSON.stringify(old.messages) !== JSON.stringify(b.messages.slice(0, n)) || JSON.stringify([old.system, old.tools]) !== JSON.stringify([b.system, b.tools])) return "earlier messages were edited";
  }
  return null;
}

export async function fakeClaude(script: (b: Body) => Reply | Promise<Reply>, port = 0, pause = 0) {
  const seen: Body[] = [];
  let ids = 0;
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const body = JSON.parse(raw) as Body;
    const fault = broken(body, seen);
    seen.push(body);
    const r: Reply = fault ? { status: 400, text: fault } : await script(body);
    if (r.status) {
      res.writeHead(r.status, { "content-type": "application/json", "x-should-retry": "false" });
      return res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: r.text ?? "no" } }));
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    const wait = () => new Promise((d) => setTimeout(d, pause));
    send("message_start", { message: { id: `msg_${ids++}`, type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 10, output_tokens: 1 } } });
    let index = 0;
    send("content_block_start", { index, content_block: { type: "thinking", thinking: "", signature: "" } });
    send("content_block_delta", { index, delta: { type: "signature_delta", signature: `sig${ids++}` } });
    send("content_block_stop", { index: index++ });
    if (r.text) {
      send("content_block_start", { index, content_block: { type: "text", text: "", citations: r.cites ? [] : null } });
      if (r.cites) send("content_block_delta", { index, delta: { type: "citations_delta", citation: { type: "search_result_location", cited_text: "x", source: "document:x", title: r.cites, search_result_index: 0, start_block_index: 0, end_block_index: 1 } } });
      for (const bit of r.text.match(/[\s\S]{1,12}/g)!) { send("content_block_delta", { index, delta: { type: "text_delta", text: bit } }); if (pause) await wait(); }
      send("content_block_stop", { index: index++ });
    }
    for (const t of r.tools ?? []) {
      send("content_block_start", { index, content_block: { type: "tool_use", id: `toolu_${ids++}`, name: t.name, input: {} } });
      send("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(t.input) } });
      send("content_block_stop", { index: index++ });
    }
    send("message_delta", { delta: { stop_reason: r.stop ?? (r.tools?.length ? "tool_use" : "end_turn"), stop_sequence: null }, usage: { output_tokens: 50 } });
    send("message_stop", {});
    res.end();
  });
  await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, close: () => new Promise((d) => server.close(d)) };
}
