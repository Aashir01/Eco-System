"use client";
import { useState } from "react";
import { Chips, FinderBar, pressable } from "./shared";

const NAMES = ["", "front tooth", "second front tooth", "canine", "first premolar", "second premolar", "first molar", "second molar", "wisdom tooth"];
const UPPER = [38, 34, 36, 33, 33, 45, 44, 40];
const LOWER = [25, 27, 32, 32, 33, 46, 45, 40];
const DEPTH = [40, 38, 42, 44, 45, 52, 52, 48];

type Tooth = { id: number; x: number; y: number; a: number; w: number; d: number; name: string };

/** Lay teeth along half an ellipse, each taking its own width of arc. */
function arch(top: boolean): Tooth[] {
  const widths = top ? UPPER : LOWER;
  const [cx, cy, rx, ry] = top ? [280, 262, 196, 214] : [280, 318, 178, 204];
  const pt = (t: number) => ({ x: cx - rx * Math.cos(t), y: cy + (top ? -1 : 1) * ry * Math.sin(t) });
  const N = 720;
  const len = [0];
  for (let i = 1; i <= N; i++) {
    const a = pt(((i - 1) / N) * Math.PI), b = pt((i / N) * Math.PI);
    len.push(len[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const order = [8, 7, 6, 5, 4, 3, 2, 1, 1, 2, 3, 4, 5, 6, 7, 8];
  const total = order.reduce((s, p) => s + widths[p - 1], 0);
  const k = len[N] / total;
  let run = 0;
  return order.map((p, i) => {
    const w = widths[p - 1];
    const mid = (run + w / 2) * k;
    run += w;
    const t = (len.findIndex((l) => l >= mid) / N) * Math.PI;
    const { x, y } = pt(t);
    const nx = -Math.cos(t) / rx, ny = ((top ? -1 : 1) * Math.sin(t)) / ry;
    const right = i < 8; // the chart faces you, so your right is on the left
    const quadrant = top ? (right ? 1 : 2) : right ? 4 : 3;
    return {
      id: quadrant * 10 + p, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
      a: Math.round((Math.atan2(ny, nx) * 180) / Math.PI) + 90, w: w * k - 4, d: DEPTH[p - 1],
      name: `${top ? "Upper" : "Lower"} ${right ? "right" : "left"} ${NAMES[p]}`,
    };
  });
}
const TEETH = [...arch(true), ...arch(false)];

const FEELINGS = [
  { key: "cold", label: "Hurts with cold", category: "pain" },
  { key: "ache", label: "Aches", category: "pain" },
  { key: "chip", label: "Chipped", category: "pain" },
  { key: "gone", label: "Missing", category: "implants" },
  { key: "stain", label: "Stained", category: "whitening" },
  { key: "crook", label: "Crooked", category: "braces" },
] as const;

export function ToothFinder() {
  const [picked, setPicked] = useState<number[]>([26]);
  const [feel, setFeel] = useState<(typeof FEELINGS)[number]["key"] | null>("cold");
  const f = FEELINGS.find((x) => x.key === feel);
  const names = picked.map((id) => `${TEETH.find((t) => t.id === id)!.name} (${id})`);
  const note = names.length ? `${names.join(", ")}${f ? `: ${f.label.toLowerCase()}` : ""}` : "";
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-6)));
  return (
    <div className="finder">
      <svg viewBox="40 0 480 580" className="finder-art tooth-art" role="group" aria-label="Tooth chart, facing you. Pick one or more teeth.">
        <path d="M84 262a196 214 0 0 1 392 0" className="gum" />
        <path d="M102 318a178 204 0 0 0 356 0" className="gum" />
        {TEETH.map((t) => (
          <g key={t.id} transform={`translate(${t.x} ${t.y}) rotate(${t.a})`} className="tooth" aria-pressed={picked.includes(t.id)} aria-label={t.name} {...pressable(() => toggle(t.id))}>
            <rect x={-t.w / 2} y={-t.d / 2} width={t.w} height={t.d} rx={Math.min(15, t.w / 2.4)} />
            <path d={`M${-t.w / 2 + 9} ${-t.d / 2 + 9}h${Math.max(4, t.w - 24)}`} className="gloss" />
          </g>
        ))}
        <text x="280" y="322" textAnchor="middle" className="tooth-no">{picked.at(-1) ?? ""}</text>
        <text x="126" y="282" className="side"><tspan>Your</tspan><tspan x="126" dy="24">right</tspan></text>
        <text x="434" y="282" textAnchor="end" className="side"><tspan>Your</tspan><tspan x="434" dy="24">left</tspan></text>
      </svg>
      <Chips label="What's it doing?" options={FEELINGS} value={feel} onPick={(k) => setFeel(k === feel ? null : k)} />
      <FinderBar app="enamel" note={note} category={f && picked.length ? f.category : "checkup"} cta="Find a dentist" empty="Nothing hurts? Book a check-up." />
    </div>
  );
}
