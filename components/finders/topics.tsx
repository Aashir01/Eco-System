"use client";
import { useState } from "react";
import { FinderBar } from "./shared";

const BOXES = [
  { key: "grief", label: "Someone I lost", w: 46 }, { key: "work", label: "Work", w: 32 },
  { key: "anxiety", label: "Worry that won't switch off", w: 62 }, { key: "adhd", label: "Focus", w: 30 },
  { key: "couples", label: "Us", w: 24 }, { key: "mood", label: "Feeling flat", w: 40 }, { key: "family", label: "Family", w: 30 },
];

export function TopicFinder() {
  const [open, setOpen] = useState<string[]>(["anxiety"]);
  const picked = BOXES.filter((b) => open.includes(b.key));
  return (
    <div className="finder">
      <div className="boxes" role="group" aria-label="What would you like to talk about?">
        {BOXES.map((b, i) => (
          <button key={b.key} type="button" className="box" aria-pressed={open.includes(b.key)} style={{ flexBasis: `${b.w}%`, "--tilt": `${[-2.2, 1.6, 1.1, -2.6, 3, -1.4, 2][i]}deg` } as React.CSSProperties}
            onClick={() => setOpen((o) => (o.includes(b.key) ? o.filter((x) => x !== b.key) : [...o, b.key]))}>
            <span className="tape" aria-hidden="true" />
            {b.label}
          </button>
        ))}
      </div>
      <FinderBar app="unpack" category={open.at(-1) ?? null} note={picked.length ? `I'd like to talk about: ${picked.map((p) => p.label.toLowerCase()).join(", ")}` : ""} cta="Find a therapist" empty="Not sure yet is a fine place to start." />
    </div>
  );
}
