"use client";
import { useState } from "react";
import type { AppKey } from "@/lib/apps";
import { Chips, FinderBar, pressable } from "./shared";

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
    { key: "head", label: "Head", x: 380, y: 44, lx: 240, ly: 50, category: "nerves" },
    { key: "eyes", label: "Eyes", x: 398, y: 72, lx: 540, ly: 50, category: "eyes" },
    { key: "ear", label: "Ears and throat", x: 380, y: 124, lx: 580, ly: 130, category: "ent" },
    { key: "heart", label: "Heart", x: 404, y: 214, lx: 590, ly: 214, category: "heart" },
    { key: "skin", label: "Skin", x: 284, y: 262, lx: 160, ly: 196, category: "skin" },
    { key: "stomach", label: "Stomach", x: 380, y: 296, lx: 172, ly: 330, category: "stomach" },
    { key: "womens", label: "Women's health", x: 380, y: 356, lx: 588, ly: 462, category: "womens" },
    { key: "joints", label: "Joints", x: 342, y: 490, lx: 200, ly: 490, category: "bones" },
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
    { key: "scalp", label: "Scalp", x: 104, y: 190, lx: 92, ly: 104, category: "massage" },
    { key: "neck", label: "Neck", x: 176, y: 206, lx: 196, ly: 40, category: "massage" },
    { key: "shoulders", label: "Shoulders", x: 238, y: 184, lx: 352, ly: 36, category: "massage" },
    { key: "lower", label: "Lower back", x: 358, y: 188, lx: 446, ly: 112, category: "massage" },
    { key: "legs", label: "Legs", x: 530, y: 214, lx: 620, ly: 112, category: "massage" },
    { key: "feet", label: "Feet", x: 690, y: 226, lx: 700, ly: 34, category: "massage" },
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
    { key: "neck", label: "Neck", x: 390, y: 146, lx: 232, ly: 100, category: "neck" },
    { key: "shoulder", label: "Shoulder", x: 382, y: 188, lx: 600, ly: 200, category: "shoulder" },
    { key: "back", label: "Back", x: 356, y: 276, lx: 148, ly: 310, category: "back" },
    { key: "hip", label: "Hip", x: 350, y: 366, lx: 520, ly: 300, category: "hip" },
    { key: "knee", label: "Knee", x: 500, y: 404, lx: 650, ly: 404, category: "knee" },
    { key: "ankle", label: "Ankle", x: 488, y: 548, lx: 646, ly: 510, category: "ankle" },
  ],
};

function BodyMap({ fig, picked, onPick, label }: { fig: Figure; picked: string | null; onPick: (k: string) => void; label: string }) {
  return (
    <svg viewBox={fig.box} className="finder-art body-art" role="group" aria-label={label}>
      {fig.ground}
      {fig.limbs.map((l) => <path key={l.d} d={l.d} strokeWidth={l.w} className="limb" />)}
      <circle cx={fig.head[0]} cy={fig.head[1]} r={fig.head[2]} className="head" />
      {fig.spots.map((s) => {
        const w = s.label.length * fig.font * 0.54 + 44;
        return (
          <g key={s.key} className="spot" aria-pressed={picked === s.key} aria-label={s.label} {...pressable(() => onPick(s.key))}>
            <path d={`M${s.x} ${s.y}L${s.lx} ${s.ly}`} className="lead" />
            <circle cx={s.x} cy={s.y} r={fig.joints ? 20 : 13} className="dot" />
            <rect x={s.lx - w / 2} y={s.ly - 29} width={w} height="58" rx="29" className="tag" />
            <text x={s.lx} y={s.ly + 9} textAnchor="middle" fontSize={fig.font}>{s.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

const MORE = [{ key: "gp", label: "Not sure" }, { key: "child", label: "It's for a child" }] as const;
const SINCE = [{ key: "days", label: "Days" }, { key: "weeks", label: "Weeks" }, { key: "months", label: "Months" }, { key: "sports", label: "A sports injury" }, { key: "postop", label: "Since surgery" }] as const;
const PRESSURE = ["Barely there", "Light", "Medium", "Firm", "As firm as you've got"];

export function BodyFinder({ app }: { app: Extract<AppKey, "rounds" | "steep" | "limber"> }) {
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
        <BodyMap fig={fig} picked={spot} onPick={pick} label="Pick the part of the body" />
        <Chips label="Or start here" options={MORE} value={more} onPick={(k) => { setMore(k === more ? null : k); setSpot(null); }} />
        <FinderBar app={app} category={category} note={s ? `Area: ${s.label.toLowerCase()}` : ""} cta="See who can help" empty={more === "child" ? "Doctors who look after children" : "A GP is a good place to start."} />
      </div>
    );
  }
  if (app === "limber") {
    const special = since === "sports" || since === "postop";
    const when = SINCE.find((x) => x.key === since)?.label.toLowerCase();
    return (
      <div className="finder">
        <BodyMap fig={fig} picked={spot} onPick={pick} label="Pick the joint" />
        <Chips label="How long has it been?" options={SINCE} value={since} onPick={(k) => setSince(k === since ? null : k)} />
        <FinderBar app={app} category={special ? since : s?.category ?? null} note={s ? `${s.label}${when ? `, ${special ? when : `for ${when}`}` : ""}` : ""} cta="Find a physio" empty="Pick the joint that's bothering you." />
      </div>
    );
  }
  return (
    <div className="finder">
      <BodyMap fig={fig} picked={spot} onPick={pick} label="Pick where you hold tension" />
      <label className="slider">
        <span>Pressure: <b>{PRESSURE[firm]}</b></span>
        <input type="range" min={0} max={4} value={firm} onChange={(e) => setFirm(+e.target.value)} aria-valuetext={PRESSURE[firm]} />
      </label>
      <FinderBar app={app} category={s ? "massage" : null} note={s ? `Focus on ${s.label.toLowerCase()}, pressure: ${PRESSURE[firm].toLowerCase()}` : ""} cta="Find a table" empty="Pick a spot, or just browse." />
    </div>
  );
}
