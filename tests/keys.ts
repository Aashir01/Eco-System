import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { APPS, APP_KEYS, PLANS } from "@/lib/apps";

/** Finds every piece of text the app can translate, by reading the code. */
const need = createRequire(import.meta.url);
type Node = { type: string; [k: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const { parse } = need("next/dist/compiled/babel/parser") as { parse: (s: string, o: object) => Node };

const root = path.resolve(import.meta.dirname, "..");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
const files = ["app", "components", "lib"].flatMap((d) => walk(path.join(root, d))).filter((f) => !f.includes("/lib/i18n/ur."));
const trees = new Map(files.map((f) => [f, parse(readFileSync(f, "utf8"), { sourceType: "module", plugins: ["typescript", "jsx"] })]));

/** The strings an argument can turn out to be. */
const strings = (n: Node | undefined): string[] =>
  !n ? [] : n.type === "StringLiteral" ? [n.value] : n.type === "TemplateLiteral" && !n.expressions.length ? [n.quasis[0].value.cooked]
    : n.type === "ConditionalExpression" ? [...strings(n.consequent), ...strings(n.alternate)] : n.type === "LogicalExpression" ? [...strings(n.left), ...strings(n.right)] : [];

const ARGS: Record<string, number[]> = { t: [0], theirs: [0], mark: [0], msg: [0], titled: [0], rich: [1], plural: [2, 3], text: [2], int: [2], cents: [2], FormError: [0], BookingError: [0], ToldError: [0] };

function keysIn(tree: Node) {
  const out = new Set<string>();
  const visit = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== "object" || !("type" in n)) return;
    const x = n as Node;
    if (x.type === "CallExpression" || x.type === "NewExpression") {
      const name = x.callee.type === "Identifier" ? x.callee.name : x.callee.type === "MemberExpression" && x.callee.property.name === "t" ? "t" : "";
      // A database call named t, inside a transaction, starts with a statement and not with words.
      if (Object.hasOwn(ARGS, name)) for (const i of ARGS[name]) for (const s of strings(x.arguments[i])) if (!/^(insert|select|update|delete) /.test(s)) out.add(s);
    }
    for (const [k, v] of Object.entries(x)) if (k !== "loc") visit(v);
  };
  visit(tree.program);
  return out;
}

const directive = (f: string) => trees.get(f)!.program.directives[0]?.value.value as string | undefined;
function importsOf(f: string) {
  return (trees.get(f)!.program.body as Node[]).filter((n) => ["ImportDeclaration", "ExportNamedDeclaration"].includes(n.type) && n.source && n.importKind !== "type")
    .map((n) => { const s = n.source.value as string; return s.startsWith("@/") ? path.join(root, s.slice(2)) : s.startsWith(".") ? path.resolve(path.dirname(f), s) : ""; })
    .flatMap((b) => [`${b}.ts`, `${b}.tsx`].filter((p) => b && existsSync(p) && trees.has(p)));
}

/** Text the browser needs: what's in client components, and in the plain modules they pull in. */
const inBrowser = new Set<string>();
const follow = (f: string) => { if (inBrowser.has(f) || directive(f) === "use server") return; inBrowser.add(f); importsOf(f).forEach(follow); };
files.filter((f) => directive(f) === "use client").forEach(follow);

export const clientKeys = new Set<string>(), serverKeys = new Set<string>();
for (const f of files) for (const k of keysIn(trees.get(f)!)) (inBrowser.has(f) ? clientKeys : serverKeys).add(k);
for (const k of APP_KEYS) {
  const a = APPS[k];
  for (const s of [a.trade, a.pro, a.place, a.places, a.headline, a.lede, a.forPros, a.noteLabel, a.licence, a.urgent, ...a.categories.map((c) => c.label)]) if (s) serverKeys.add(s);
}
for (const p of Object.values(PLANS)) { serverKeys.add(p.name); serverKeys.add(p.blurb); }
for (const k of clientKeys) serverKeys.delete(k);
