"use client";
import { useState } from "react";
import { Chips, FinderBar } from "./shared";
import { mark } from "@/lib/i18n/core";
import { useT } from "../i18n";

const KINDS = [{ key: "dog", label: mark("Dog") }, { key: "cat", label: mark("Cat") }, { key: "rabbit", label: mark("Rabbit") }, { key: "bird", label: mark("Bird") }] as const;
type Kind = (typeof KINDS)[number]["key"];
const WHY = [
  { key: "unwell", label: mark("Not well") }, { key: "vaccination", label: mark("Boosters") }, { key: "checkup", label: mark("Check-up") }, { key: "teeth", label: mark("Teeth") }, { key: "grooming", label: mark("Needs a wash") },
] as const;

const Eyes = ({ y = 250, dx = 56, r = 15 }) => <g className="pet-ink"><circle cx={280 - dx} cy={y} r={r} /><circle cx={280 + dx} cy={y} r={r} /></g>;
const FACE: Record<Kind, React.ReactNode> = {
  dog: (
    <>
      <path d="M150 150C80 130 60 250 96 330C120 372 160 340 168 290Z" className="pet-dark" /><path d="M410 150C480 130 500 250 464 330C440 372 400 340 392 290Z" className="pet-dark" />
      <path d="M280 92C390 92 424 170 418 260C412 350 360 396 280 396C200 396 148 350 142 260C136 170 170 92 280 92Z" className="pet-fur" />
      <path d="M330 104C400 120 424 190 416 262C380 290 322 262 326 200Z" className="pet-dark" />
      <ellipse cx="280" cy="322" rx="78" ry="62" className="pet-pale" /><Eyes y={236} />
      <path d="M246 288C246 268 314 268 314 288C314 306 292 318 280 318C268 318 246 306 246 288Z" className="pet-ink" />
      <path d="M280 318V340M280 340C268 360 244 356 238 344M280 340C292 360 316 356 322 344" className="pet-line" />
      <path d="M262 353C262 398 298 398 298 353C290 360 270 360 262 353Z" className="pet-tongue" />
    </>
  ),
  cat: (
    <>
      <path d="M150 210L142 78C190 86 230 118 246 150ZM410 210L418 78C370 86 330 118 314 150Z" className="pet-dark" />
      <path d="M280 124C390 124 432 190 426 268C420 350 360 392 280 392C200 392 140 350 134 268C128 190 170 124 280 124Z" className="pet-fur" />
      <path d="M258 126L280 196L302 126ZM214 134L236 184L246 128ZM346 134L324 184L314 128Z" className="pet-dark" />
      <ellipse cx="280" cy="326" rx="64" ry="44" className="pet-pale" /><Eyes y={254} dx={66} r={18} />
      <path d="M264 298H296L280 316Z" className="pet-tongue" /><path d="M280 316V330M280 330C270 346 250 344 244 334M280 330C290 346 310 344 316 334M168 306L92 292M170 326L98 336M392 306L468 292M390 326L462 336" className="pet-line" />
    </>
  ),
  rabbit: (
    <>
      <path d="M232 190C180 150 168 20 214 14C262 10 272 120 266 180ZM328 190C380 150 412 60 372 34C328 10 290 110 294 180Z" className="pet-fur" /><path d="M234 160C208 120 204 50 220 46C240 44 250 110 250 160Z" className="pet-tongue" />
      <path d="M280 156C372 156 408 218 402 284C396 352 350 392 280 392C210 392 164 352 158 284C152 218 188 156 280 156Z" className="pet-fur" />
      <ellipse cx="240" cy="334" rx="46" ry="38" className="pet-pale" /><ellipse cx="320" cy="334" rx="46" ry="38" className="pet-pale" /><Eyes y={260} dx={74} />
      <path d="M264 300H296L280 318Z" className="pet-tongue" /><path d="M266 346H294V376H266ZM280 346V376" className="pet-tooth" />
    </>
  ),
  bird: (
    <>
      <path d="M280 110C250 60 272 30 262 6C300 22 300 60 300 96C316 66 340 56 346 36C358 74 336 104 316 122Z" className="pet-dark" />
      <path d="M280 104C390 104 420 190 414 270C408 352 352 396 280 396C208 396 152 352 146 270C140 190 170 104 280 104Z" className="pet-fur" />
      <circle cx="206" cy="292" r="30" className="pet-tongue" /><circle cx="354" cy="292" r="30" className="pet-tongue" /><Eyes y={228} dx={64} r={17} />
      <path d="M280 236C322 236 330 278 316 306C306 326 290 336 280 346C270 336 254 326 244 306C230 278 238 236 280 236Z" className="pet-dark" /><path d="M248 288C270 298 290 298 312 288" className="pet-line" />
    </>
  ),
};

export function PetFinder() {
  const t = useT();
  const [kind, setKind] = useState<Kind>("dog");
  const [name, setName] = useState("Biscuit");
  const [why, setWhy] = useState<(typeof WHY)[number]["key"]>("unwell");
  const exotic = kind === "rabbit" || kind === "bird";
  const w = WHY.find((x) => x.key === why)!;
  return (
    <div className="finder finder-split">
      <svg viewBox="40 0 480 560" className="finder-art" role="img" aria-label={name ? t("{animal} with {name} on the collar tag", { animal: t(KINDS.find((k) => k.key === kind)!.label), name }) : t(KINDS.find((k) => k.key === kind)!.label)}>
        {FACE[kind]}
        <path d="M168 396C230 436 330 436 392 396L398 432C330 474 230 474 162 432Z" className="pet-collar" />
        <circle cx="280" cy="500" r="54" className="pet-tag" /><circle cx="280" cy="458" r="6" className="pet-ink" />
        <text x="280" y="510" textAnchor="middle" className="pet-name" textLength={name.length > 7 ? 92 : undefined} lengthAdjust="spacingAndGlyphs" fontSize={name.length > 7 ? 20 : 26}>{name}</text>
      </svg>
      <div className="finder-controls">
        <Chips label={t("Who's coming in?")} options={KINDS} value={kind} onPick={setKind} />
        <label className="field"><span>{t("Their name")}</span><input value={name} maxLength={12} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
        <Chips label={t("What for?")} options={WHY} value={why} onPick={setWhy} />
      </div>
      <FinderBar app="heel" category={exotic && why !== "grooming" ? "exotic" : why} note={`${name || t("Our pet")}${t(", ")}${t(KINDS.find((k) => k.key === kind)!.label).toLowerCase()}: ${t(w.label).toLowerCase()}`} cta={t("Find a vet")} empty="" />
    </div>
  );
}
