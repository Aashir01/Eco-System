import { Fragment } from "react";
import { fill, type T, type Vars } from "@/lib/i18n/core";

type Part = React.ReactNode | ((words: string) => React.ReactNode);

/** For a sentence with a link or a component inside it: rich(t, "Read the <a>rules</a> for {name}", { a: (w) => <Link…>{w}</Link>, name: <b>…</b> }). */
export function rich(t: T, en: string, parts: Record<string, Part>, vars?: Vars) {
  return t.raw(en).split(/(<\w+>.*?<\/\w+>|\{\w+\})/).map((s, i) => {
    const tag = /^<(\w+)>(.*)<\/\w+>$/.exec(s);
    const slot = /^\{(\w+)\}$/.exec(s);
    const part = parts[tag?.[1] ?? slot?.[1] ?? ""];
    // <b> and {b} can stand in one sentence: only a tag takes a function, a slot falls back to the values.
    if (part === undefined || (slot && typeof part === "function")) return fill(s, vars, t.lang);
    return <Fragment key={i}>{typeof part === "function" ? part(fill(tag?.[2] ?? "", vars, t.lang)) : part}</Fragment>;
  });
}

/** A phone number people can tap. It reads left to right in every language. */
export const Phone = ({ n }: { n: string }) => <a href={`tel:${n.replace(/[^\d+]/g, "")}`} dir="ltr">{n}</a>;

/** Opens a chat with the message written. The person presses send themselves. */
export const WhatsApp = ({ href, label }: { href: string; label: string }) => <a className="btn btn-quiet" href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
