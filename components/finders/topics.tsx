"use client";
import { useState } from "react";
import { FinderBar } from "./shared";
import { mark } from "@/lib/i18n/core";
import { useT } from "../i18n";

const BOXES = [
  { key: "grief", label: mark("Someone I lost"), w: 46 }, { key: "work", label: mark("Work"), w: 32 },
  { key: "anxiety", label: mark("Worry that won't switch off"), w: 62 }, { key: "adhd", label: mark("Focus"), w: 30 },
  { key: "couples", label: mark("Us"), w: 24 }, { key: "mood", label: mark("Feeling flat"), w: 40 }, { key: "family", label: mark("Family"), w: 30 },
];

export function TopicFinder() {
  const t = useT();
  const [open, setOpen] = useState<string[]>(["anxiety"]);
  const picked = BOXES.filter((b) => open.includes(b.key));
  return (
    <div className="finder">
      <div className="boxes" role="group" aria-label={t("What would you like to talk about?")}>
        {BOXES.map((b, i) => (
          <button key={b.key} type="button" className="box" aria-pressed={open.includes(b.key)} style={{ flexBasis: `${b.w}%`, "--tilt": `${[-2.2, 1.6, 1.1, -2.6, 3, -1.4, 2][i]}deg` } as React.CSSProperties}
            onClick={() => setOpen((o) => (o.includes(b.key) ? o.filter((x) => x !== b.key) : [...o, b.key]))}>
            <span className="tape" aria-hidden="true" />
            {t(b.label)}
          </button>
        ))}
      </div>
      <FinderBar app="unpack" category={open.at(-1) ?? null} note={picked.length ? t("I'd like to talk about: {list}", { list: picked.map((p) => t(p.label).toLowerCase()).join(t(", ")) }) : ""} cta={t("Find a therapist")} empty={t("Not sure yet is a fine place to start.")} />
    </div>
  );
}
