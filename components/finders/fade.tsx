"use client";
import { useState } from "react";
import { Chips, FinderBar } from "./shared";

const HEIGHT = [
  { key: "low", label: "Low", skin: 384, full: 300 },
  { key: "mid", label: "Mid", skin: 330, full: 226 },
  { key: "high", label: "High", skin: 262, full: 150 },
  { key: "none", label: "No fade", skin: 900, full: 890 },
] as const;
const GUARD = [0, 1, 2, 3, 4].map((g) => ({ key: String(g), label: g ? `#${g}` : "Skin" }));

const HEAD = "M150 600L156 476C100 424 74 344 80 246C88 120 172 42 294 44C400 46 448 122 446 214C446 236 452 246 458 260L492 322C498 336 488 344 470 346C466 356 474 366 470 374C464 378 462 382 468 388C472 398 462 404 462 414C468 446 458 470 424 474C396 476 372 472 356 482C348 512 350 556 356 600Z";
const HAIR = "M156 470C100 424 74 344 80 246C88 120 172 42 294 44C382 46 432 98 442 164C418 158 398 168 392 196L382 252C362 258 350 280 348 306L346 366L322 366L318 286L252 270L236 350L214 420Z";
const BEARD = "M322 330L348 330C352 372 372 396 402 398C418 384 446 378 470 380C464 396 462 404 462 414C468 446 458 470 424 474C396 476 372 472 356 482C334 456 322 400 322 330Z";

export function FadeFinder() {
  const [h, setH] = useState<(typeof HEIGHT)[number]["key"]>("mid");
  const [g, setG] = useState("0");
  const [beard, setBeard] = useState<"yes" | "no">("no");
  const height = HEIGHT.find((x) => x.key === h)!;
  const floor = [0.02, 0.2, 0.34, 0.48, 0.62][+g];
  const rows = Array.from({ length: 48 }, (_, i) => 40 + i * 9.4);
  const thick = (y: number) => {
    const t = Math.max(0, Math.min(1, (height.skin - y) / (height.skin - height.full)));
    return 9.8 * Math.max(floor, t);
  };
  const parts = [h === "none" ? "Scissor cut, no fade" : `${height.label} fade, ${g === "0" ? "down to skin" : `guard #${g}`}`, beard === "yes" && "beard shaped"].filter(Boolean).join(", ");
  return (
    <div className="finder finder-split">
      <svg viewBox="50 20 470 580" className="finder-art fade-art" role="img" aria-label={`Side of a head showing: ${parts}`}>
        <defs>
          <clipPath id="hair-clip"><path d={HAIR} /></clipPath>
          <clipPath id="beard-clip"><path d={BEARD} /></clipPath>
        </defs>
        <path d={HEAD} className="skin" />
        <g clipPath="url(#hair-clip)">
          {rows.map((y) => <rect key={y} x="60" width="420" y={y} height="9.8" className="hair-row" style={{ transform: `scaleY(${(thick(y) / 9.8).toFixed(3)})` }} />)}
        </g>
        {beard === "yes" && <g clipPath="url(#beard-clip)">{rows.map((y) => <rect key={y} x="300" width="200" y={y} height="8.4" className="hair-row" />)}</g>}
        <path d="M262 288C266 256 316 254 320 292C322 322 304 330 302 352C300 376 268 376 268 348C268 326 260 312 262 288Z" className="ear" />
        <path d="M280 292C284 276 304 278 304 296C303 312 290 314 290 332" className="ear-in" />
        <path d="M418 226C428 220 438 222 444 228" className="ear-in" />
        {h !== "none" && <path d={`M56 ${height.skin}H516`} className="guide" />}
      </svg>
      <div className="finder-controls">
        <Chips label="Fade" options={HEIGHT} value={h} onPick={setH} />
        {h !== "none" && <Chips label="Guard at the bottom" options={GUARD} value={g} onPick={setG} />}
        <Chips label="Beard too?" options={[{ key: "no", label: "No" }, { key: "yes", label: "Yes, shape it" }] as const} value={beard} onPick={setBeard} />
      </div>
      <FinderBar app="fade" category={h === "none" ? "scissor" : "fade"} note={parts} cta="Find a chair" empty="" />
    </div>
  );
}
