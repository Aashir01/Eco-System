import { fakeClaude, lastText, results, type Body, type Reply } from "./fake-claude";

/** For trying the screens without a key: npx tsx tests/fake-server.ts, then start the app with ANTHROPIC_BASE_URL=http://127.0.0.1:4011 ANTHROPIC_API_KEY=x */
const text = (r: any) => (typeof r.content === "string" ? r.content : "");
function script(b: Body): Reply {
  const said = lastText(b).toLowerCase();
  const back = results(b);
  const today = /\((\d{4}-\d{2}-\d{2})\)/.exec(JSON.stringify(b.messages.findLast((m) => m.role === "system")))![1];
  if (back.length) {
    const r = back[0];
    if (Array.isArray(r.content)) return { text: r.content[0].content[0].text.split("\n").slice(1).join(" "), cites: r.content[0].title };
    if (said.includes("price") && text(r).startsWith("{")) {
      const s = JSON.parse(text(r)).services[0];
      return { text: `${s.name} is ${s.price} now.`, tools: [{ name: "change_service", input: { service_id: s.id, price: 3000 } }] };
    }
    if (text(r).startsWith("{\"total\"")) { const t = JSON.parse(text(r)); return { text: `You took ${t.total.income} from ${t.total.visits} visits this month. ${t.by_person[0].name} brought in the most, ${t.by_person[0].income}.` }; }
    if (text(r).startsWith("{\"ref\"")) { const rows = text(r).split("\n").map((l: string) => JSON.parse(l)); return { text: `${rows.length} bookings.\n` + rows.slice(0, 6).map((x: any) => `- ${x.when.slice(11)} ${x.customer}, ${x.service} with ${x.with}`).join("\n") }; }
    return { text: text(r) };
  }
  if (said.includes("price")) return { tools: [{ name: "get_business", input: {} }] };
  if (/month|make|earn/.test(said)) return { tools: [{ name: "get_report", input: { from: today.slice(0, 8) + "01", to: today } }] };
  if (/tomorrow|today/.test(said)) return { tools: [{ name: "list_bookings", input: { from: today, to: today } }] };
  return { tools: [{ name: "search_knowledge", input: { query: lastText(b) } }] };
}
fakeClaude(script, 4011, 25).then((f) => console.log(f.url));
