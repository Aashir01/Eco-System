"use client";
import { useState } from "react";
import type { AppKey } from "@/lib/apps";
import { Chips, FinderBar, pressable } from "./shared";
import { mark } from "@/lib/i18n/core";
import { useT } from "../i18n";

type Spot = { key: string; label: string; x: number; y: number; lx: number; ly: number; category: string };
type Figure = { box: string; font: number; head: [number, number, number]; limbs: { d: string; w: number }[]; ground?: React.ReactNode; spots: Spot[]; joints?: boolean };

const STANDING: Figure = {
  box: "98 12 616 648", font: 25,
  head: [380, 74, 46],
  limbs: [
    { d: "M380 110V170", w: 36 }, { d: "M322 184H438L420 350H340Z", w: 56 },
    { d: "M312 184L272 290L258 396", w: 40 }, { d: "M448 184L488 290L502 396", w: 40 },
    { d: "M349 360L342 490L340 620", w: 54 }, { d: "M411 360L418 490L420 620", w: 54 },
  ],
  spots: [
    { key: "head", label: mark("Head"), x: 380, y: 44, lx: 240, ly: 50, category: "nerves" },
    { key: "eyes", label: mark("Eyes"), x: 398, y: 72, lx: 540, ly: 50, category: "eyes" },
    { key: "ear", label: mark("Ears and throat"), x: 380, y: 124, lx: 580, ly: 130, category: "ent" },
    { key: "heart", label: mark("Heart"), x: 404, y: 214, lx: 590, ly: 214, category: "heart" },
    { key: "skin", label: mark("Skin"), x: 284, y: 262, lx: 160, ly: 196, category: "skin" },
    { key: "stomach", label: mark("Stomach"), x: 380, y: 296, lx: 172, ly: 330, category: "stomach" },
    { key: "womens", label: mark("Women's health"), x: 380, y: 356, lx: 588, ly: 462, category: "womens" },
    { key: "joints", label: mark("Joints"), x: 342, y: 490, lx: 200, ly: 490, category: "bones" },
  ],
};

const LYING: Figure = {
  box: "20 0 740 390", font: 30,
  head: [120, 210, 42],
  ground: <><rect x="40" y="272" width="690" height="34" rx="17" className="table" /><rect x="90" y="300" width="24" height="86" className="table" /><rect x="650" y="300" width="24" height="86" className="table" /></>,
  limbs: [
    { d: "M155 214H200", w: 34 }, { d: "M214 206L380 214", w: 84 }, { d: "M380 218L540 226L690 232", w: 56 }, { d: "M222 214L330 246L420 250", w: 34 },
  ],
  spots: [
    { key: "scalp", label: mark("Scalp"), x: 104, y: 190, lx: 92, ly: 104, category: "massage" },
    { key: "neck", label: mark("Neck"), x: 176, y: 206, lx: 196, ly: 40, category: "massage" },
    { key: "shoulders", label: mark("Shoulders"), x: 238, y: 184, lx: 352, ly: 36, category: "massage" },
    { key: "lower", label: mark("Lower back"), x: 358, y: 188, lx: 446, ly: 112, category: "massage" },
    { key: "legs", label: mark("Legs"), x: 530, y: 214, lx: 620, ly: 112, category: "massage" },
    { key: "feet", label: mark("Feet"), x: 690, y: 226, lx: 700, ly: 34, category: "massage" },
  ],
};

const LUNGE: Figure = {
  box: "78 30 630 570", font: 25,
  joints: true,
  head: [404, 92, 42],
  ground: <path d="M40 588H720" className="floor" />,
  limbs: [
    { d: "M396 130L382 176", w: 34 }, { d: "M380 190L348 352", w: 88 }, { d: "M380 184L478 150L566 74", w: 38 }, { d: "M376 188L286 250L206 196", w: 38 },
    { d: "M350 366L500 404L488 548L548 562", w: 56 }, { d: "M346 366L252 480L112 556", w: 56 },
  ],
  spots: [
    { key: "neck", label: mark("Neck"), x: 390, y: 146, lx: 232, ly: 100, category: "neck" },
    { key: "shoulder", label: mark("Shoulder"), x: 382, y: 188, lx: 600, ly: 200, category: "shoulder" },
    { key: "back", label: mark("Back"), x: 356, y: 276, lx: 148, ly: 310, category: "back" },
    { key: "hip", label: mark("Hip"), x: 350, y: 366, lx: 520, ly: 300, category: "hip" },
    { key: "knee", label: mark("Knee"), x: 500, y: 404, lx: 650, ly: 404, category: "knee" },
    { key: "ankle", label: mark("Ankle"), x: 488, y: 548, lx: 646, ly: 510, category: "ankle" },
  ],
};

function BodyMap({ fig, picked, onPick, label }: { fig: Figure; picked: string | null; onPick: (k: string) => void; label: string }) {
  const t = useT();
  return (
    <svg viewBox={fig.box} className="finder-art body-art" role="group" aria-label={label}>
      {fig.ground}
      {fig.limbs.map((l) => <path key={l.d} d={l.d} strokeWidth={l.w} className="limb" />)}
      <circle cx={fig.head[0]} cy={fig.head[1]} r={fig.head[2]} className="head" />
      {fig.spots.map((s) => {
        const name = t(s.label);
        const w = name.length * fig.font * (t.lang === "en" ? 0.54 : 0.42) + (t.lang === "en" ? 44 : 60);
        return (
          <g key={s.key} className="spot" aria-pressed={picked === s.key} aria-label={name} {...pressable(() => onPick(s.key))}>
            <path d={`M${s.x} ${s.y}L${s.lx} ${s.ly}`} className="lead" />
            <circle cx={s.x} cy={s.y} r={fig.joints ? 20 : 13} className="dot" />
            <rect x={s.lx - w / 2} y={s.ly - 29} width={w} height="58" rx="29" className="tag" />
            <text x={s.lx} y={s.ly + 9} textAnchor="middle" fontSize={fig.font}>{name}</text>
          </g>
        );
      })}
    </svg>
  );
}

const MORE = [{ key: "gp", label: mark("Not sure") }, { key: "child", label: mark("It's for a child") }] as const;
const SINCE = [{ key: "days", label: mark("Days") }, { key: "weeks", label: mark("Weeks") }, { key: "months", label: mark("Months") }, { key: "sports", label: mark("A sports injury") }, { key: "postop", label: mark("Since surgery") }] as const;
const PRESSURE = [mark("Barely there"), mark("Light"), mark("Medium"), mark("Firm"), mark("As firm as you've got")];

export function BodyFinder({ app }: { app: Extract<AppKey, "rounds" | "steep" | "limber"> }) {
  const t = useT();
  const fig = { rounds: STANDING, steep: LYING, limber: LUNGE }[app];
  const [spot, setSpot] = useState<string | null>({ rounds: "heart", steep: "shoulders", limber: "knee" }[app]);
  const [more, setMore] = useState<"gp" | "child" | null>(null);
  const [since, setSince] = useState<(typeof SINCE)[number]["key"] | null>("weeks");
  const [firm, setFirm] = useState(3);
  const s = fig.spots.find((x) => x.key === spot);
  const pick = (k: string) => { setSpot(k === spot ? null : k); setMore(null); };

  if (app === "rounds") {
    const category = more ?? s?.category ?? "gp";
    return (
      <div className="finder">
        <BodyMap fig={fig} picked={spot} onPick={pick} label={t("Pick the part of the body")} />
        <Chips label={t("Or start here")} options={MORE} value={more} onPick={(k) => { setMore(k === more ? null : k); setSpot(null); }} />
        <FinderBar app={app} category={category} note={s ? t("Area: {part}", { part: t(s.label).toLowerCase() }) : ""} cta={t("See who can help")} empty={more === "child" ? t("Doctors who look after children") : t("A GP is a good place to start.")} />
      </div>
    );
  }
  if (app === "limber") {
    const special = since === "sports" || since === "postop";
    const when = SINCE.find((x) => x.key === since)?.label;
    return (
      <div className="finder">
        <BodyMap fig={fig} picked={spot} onPick={pick} label={t("Pick the joint")} />
        <Chips label={t("How long has it been?")} options={SINCE} value={since} onPick={(k) => setSince(k === since ? null : k)} />
        <FinderBar app={app} category={special ? since : s?.category ?? null} note={s ? `${t(s.label)}${when ? `${t(", ")}${special ? t(when).toLowerCase() : t("for {time}", { time: t(when).toLowerCase() })}` : ""}` : ""} cta={t("Find a physio")} empty={t("Pick the joint that's bothering you.")} />
      </div>
    );
  }
  return (
    <div className="finder">
      <BodyMap fig={fig} picked={spot} onPick={pick} label={t("Pick where you hold tension")} />
      <label className="slider">
        <span>{t("Pressure:")} <b>{t(PRESSURE[firm])}</b></span>
        <input type="range" min={0} max={4} value={firm} onChange={(e) => setFirm(+e.target.value)} aria-valuetext={t(PRESSURE[firm])} />
      </label>
      <FinderBar app={app} category={s ? "massage" : null} note={s ? t("Focus on {part}, pressure: {pressure}", { part: t(s.label).toLowerCase(), pressure: t(PRESSURE[firm]).toLowerCase() }) : ""} cta={t("Find a table")} empty={t("Pick a spot, or just browse.")} />
    </div>
  );
}
