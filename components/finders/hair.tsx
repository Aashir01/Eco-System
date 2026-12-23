"use client";
import { useState } from "react";
import { Chips, FinderBar } from "./shared";
import { mark } from "@/lib/i18n/core";
import { useT } from "../i18n";

const SHADES = [
  { key: "black", label: mark("Black"), c: ["#17120f", "#2c231f", "#473a33"] },
  { key: "brown", label: mark("Brown"), c: ["#4a2a1a", "#6b3f27", "#8c5a3a"] },
  { key: "copper", label: mark("Copper"), c: ["#9c3d14", "#c45a22", "#e07f3f"] },
  { key: "blonde", label: mark("Blonde"), c: ["#b98a45", "#d9b16b", "#f0d59c"] },
  { key: "silver", label: mark("Silver"), c: ["#8f959b", "#b6bcc1", "#dfe3e5"] },
  { key: "pink", label: mark("Pink"), c: ["#c43f74", "#ea7ba3", "#ffb8cf"] },
];
const LENGTHS = [mark("Cropped"), mark("Chin"), mark("Shoulder"), mark("Mid-back"), mark("Waist")];
const TEXTURE = [{ key: "straight", label: mark("Straight") }, { key: "wavy", label: mark("Wavy") }, { key: "curly", label: mark("Curly") }] as const;
const WANT = [
  { key: "cut", label: mark("Cut") }, { key: "colour", label: mark("Colour") }, { key: "styling", label: mark("Blow-dry") }, { key: "extensions", label: mark("Extensions") }, { key: "nails", label: mark("Nails instead") },
] as const;

function strand(i: number, n: number, len: number, tex: (typeof TEXTURE)[number]["key"]) {
  const s = (i / (n - 1)) * 2 - 1; // -1 left to 1 right
  const wob = Math.sin(i * 12.9898) * 0.5;
  const spread = 128 + (tex === "curly" ? 34 : tex === "wavy" ? 12 : 0);
  const side = 280 + s * spread;
  const end = 210 + len * 88 + Math.abs(s) * -14 + wob * 26;
  let d = `M${(280 + s * 26).toFixed(1)} 66C${(280 + s * spread * 1.05).toFixed(1)} 74 ${side.toFixed(1)} 130 ${side.toFixed(1)} 200`;
  const amp = tex === "curly" ? 15 : tex === "wavy" ? 11 : 0, step = tex === "curly" ? 24 : 58;
  if (!amp) return `${d}L${(side + s * 6).toFixed(1)} ${end.toFixed(1)}`;
  let dir = i % 2 ? 1 : -1;
  for (let y = 200; y < end; y += step, dir = -dir) d += `Q${(side + dir * amp).toFixed(1)} ${(y + step / 2).toFixed(1)} ${side.toFixed(1)} ${(y + step).toFixed(1)}`;
  return d;
}

export function HairFinder() {
  const t = useT();
  const [len, setLen] = useState(2);
  const [shade, setShade] = useState("copper");
  const [tex, setTex] = useState<(typeof TEXTURE)[number]["key"]>("wavy");
  const [want, setWant] = useState<(typeof WANT)[number]["key"]>("cut");
  const sh = SHADES.find((s) => s.key === shade)!;
  const n = 34;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - n / 2) - Math.abs(a - n / 2));
  const look = t("{length} length, {texture}, {shade}", { length: t(LENGTHS[len]), texture: t(TEXTURE.find((x) => x.key === tex)!.label).toLowerCase(), shade: t(sh.label).toLowerCase() });
  return (
    <div className="finder finder-split">
      <svg viewBox="40 30 480 560" className="finder-art" role="img" aria-label={t("Hair from behind: {look}", { look })}>
        <path d="M280 230C330 230 322 330 336 356C370 384 470 388 494 470L510 600H50L66 470C90 388 190 384 224 356C238 330 230 230 280 230Z" className="shoulders" />
        <ellipse cx="280" cy="172" rx="104" ry="122" fill={sh.c[0]} />
        {order.map((i) => <path key={i} d={strand(i, n, len, tex)} stroke={sh.c[i % 3]} strokeWidth={tex === "curly" ? 12 : 13} fill="none" strokeLinecap="round" className="strand" />)}
      </svg>
      <div className="finder-controls">
        <label className="slider">
          <span>{t("Length:")} <b>{t(LENGTHS[len])}</b></span>
          <input type="range" min={0} max={4} value={len} onChange={(e) => setLen(+e.target.value)} aria-valuetext={t(LENGTHS[len])} />
        </label>
        <fieldset className="chips">
          <legend>{t("Shade")}</legend>
          {SHADES.map((s) => <button key={s.key} type="button" className="swatch" aria-pressed={s.key === shade} aria-label={t(s.label)} title={t(s.label)} style={{ background: `linear-gradient(100deg, ${s.c[0]} 33%, ${s.c[1]} 33% 66%, ${s.c[2]} 66%)` }} onClick={() => setShade(s.key)} />)}
        </fieldset>
        <Chips label={t("Texture")} options={TEXTURE} value={tex} onPick={setTex} />
        <Chips label={t("Book me in for")} options={WANT} value={want} onPick={setWant} />
      </div>
      <FinderBar app="mane" category={want} note={want === "nails" ? "" : t("The look I want: {look}", { look: look.toLowerCase() })} cta={t("Find a salon")} empty={t("Nails it is.")} />
    </div>
  );
}
