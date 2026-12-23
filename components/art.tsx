import type { AppKey } from "@/lib/apps";
import { getT } from "@/lib/i18n/server";

const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const r = (n: number) => Math.round(n * 10) / 10;

const F = "var(--field)", O = "var(--on-field)", S = "var(--spark)", SU = "var(--surface)", A = "var(--accent)", B = "var(--bg)";
const mix = (a: string, p: number, b: string) => `color-mix(in oklab, ${a} ${p}%, ${b})`;

/** Each trade has its own sign. The name picks the variation, so a business always looks the same. */
export function Plate({ app, name, className = "" }: { app: AppKey; name: string; className?: string }) {
  const h = hash(name);
  const n = (i: number, max: number) => (h >>> (i * 3)) % max;
  const initial = name.replace(/^The /, "")[0];
  const alt = h % 3;
  return (
    <svg className={`plate ${className}`} viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {ART[app]({ n, initial, alt })}
    </svg>
  );
}

type Args = { n: (i: number, max: number) => number; initial: string; alt: number };
const ART: Record<AppKey, (a: Args) => React.ReactNode> = {
  // A vitreous enamel street sign: double rim, bolts, gloss.
  enamel: ({ initial, alt }) => {
    const [bg, fg] = alt === 1 ? ["#ffffff", A] : [A, "#ffffff"];
    return (
      <>
        <rect width="400" height="260" fill={bg} />
        <rect x="16" y="30" width="368" height="200" rx="26" fill="none" stroke={fg} strokeWidth="7" />
        {[[42, 56], [358, 56], [42, 204], [358, 204]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="7" fill={fg} opacity=".55" />)}
        <text x="200" y="188" textAnchor="middle" fontSize="168" fontWeight="800" fill={alt === 2 ? S : fg}>{initial}</text>
        <path d="M-20 0H150L20 260H-150Z" fill={fg} opacity=".09" />
      </>
    );
  },
  rounds: ({ n, initial, alt }) => {
    const x = 90 + n(1, 220), y = 60 + n(2, 140);
    return (
      <>
        <rect width="400" height="260" fill={alt ? F : A} />
        {[250, 200, 150, 100, 50].map((rad, i) => <circle key={rad} cx={x} cy={y} r={rad} fill={i % 2 ? (alt ? F : A) : mix(alt ? A : F, alt ? 28 : 34, alt ? F : A)} />)}
        <circle cx={x} cy={y} r="20" fill={S} />
        <text x="32" y="232" fontSize="64" fontWeight="600" fill={alt ? O : B}>{initial}</text>
      </>
    );
  },
  mane: ({ n, alt }) => {
    const tones = [A, mix(A, 60, S), S, mix(A, 82, "black")];
    const sway = 40 + n(1, 90), side = alt ? 1 : -1;
    return (
      <>
        <rect width="400" height="260" fill={alt === 2 ? S : SU} />
        {Array.from({ length: 17 }, (_, i) => {
          const x = 60 + i * 17;
          return <path key={i} d={`M${x} -20C${x + side * sway} 70 ${x - side * sway} 170 ${x + side * (sway * 0.7)} 290`} fill="none" stroke={tones[(i + n(2, 4)) % 4]} strokeWidth="13" strokeLinecap="round" />;
        })}
      </>
    );
  },
  fade: ({ n, alt }) => {
    const flip = alt === 1;
    return (
      <>
        <rect width="400" height="260" fill={flip ? F : SU} />
        <g transform={`rotate(${-14 + n(1, 5) * 7} 200 130)`}>
          {Array.from({ length: 26 }, (_, i) => <rect key={i} x="-80" y={-70 + i * 16} width="560" height={r(Math.max(0.8, 15 * (1 - i / 25)))} fill={flip ? O : F} />)}
        </g>
        <circle cx={330} cy={200} r="24" fill={S} />
      </>
    );
  },
  steep: ({ n, alt }) => {
    const x = 120 + n(1, 160);
    return (
      <>
        <rect width="400" height="260" fill={alt === 1 ? A : F} />
        {[300, 236, 176, 120, 70].map((w, i) => <ellipse key={w} cx={x} cy="170" rx={w} ry={w * 0.36} fill="none" stroke={alt === 1 ? F : A} strokeOpacity={0.35 + i * 0.12} strokeWidth="5" />)}
        <g transform={`translate(${x} 160) rotate(${-40 + n(2, 6) * 12})`}>
          <path d="M0 0C-52 -34 -50 -98 0 -140C50 -98 52 -34 0 0Z" fill={alt === 1 ? F : A} />
          <path d="M0 0V-128" stroke={alt === 1 ? A : F} strokeWidth="4" />
        </g>
        <circle cx={x} cy="168" r="9" fill={S} />
      </>
    );
  },
  limber: ({ n, alt }) => {
    const bend = 40 + n(1, 110);
    const [bg, a, b] = alt === 1 ? [S, F, SU] : alt === 2 ? [SU, F, S] : [F, O, SU];
    return (
      <>
        <rect width="400" height="260" fill={bg} />
        <path d={`M-20 ${250 - bend / 2}L150 ${70 + bend / 2}L420 ${220 - bend}`} fill="none" stroke={a} strokeWidth="78" strokeLinejoin="round" />
        <circle cx="150" cy={70 + bend / 2} r="58" fill={a} />
        <circle cx="150" cy={70 + bend / 2} r="24" fill={b} />
      </>
    );
  },
  unpack: ({ n, alt }) => {
    const c = [A, F, S, mix(A, 55, F)];
    return (
      <>
        <rect width="400" height="260" fill={alt === 1 ? A : SU} />
        {[[40, 170, 210], [90, 90, 190], [130, 24, 120]].map(([x, y, w], i) => {
          const k = c[(i + n(1, 4)) % 4];
          return (
            <g key={i} transform={`rotate(${n(i + 2, 9) - 4} ${x + w / 2} ${y + 40})`}>
              <rect x={x + 40} y={y} width={w} height={i === 0 ? 100 : i === 1 ? 82 : 68} rx="6" fill={alt === 1 && k === A ? F : k} />
              <rect x={x + 40 + w / 2 - 15} y={y} width="30" height="30" fill="#fff" opacity=".45" />
            </g>
          );
        })}
      </>
    );
  },
  heel: ({ n, alt }) => {
    const [bg, fg] = alt === 1 ? [S, F] : alt === 2 ? [O, F] : [F, O];
    return (
      <>
        <rect width="400" height="260" fill={bg} />
        <g fill={fg} transform={`translate(${170 + n(1, 70)} 165) rotate(${-24 + n(2, 7) * 8}) scale(1.25)`}>
          <path d="M0 -34C34 -34 66 10 58 40C50 66 22 52 0 52C-22 52 -50 66 -58 40C-66 10 -34 -34 0 -34Z" />
          <ellipse cx="-66" cy="-30" rx="21" ry="29" transform="rotate(-28 -66 -30)" />
          <ellipse cx="-25" cy="-74" rx="21" ry="31" transform="rotate(-8 -25 -74)" />
          <ellipse cx="25" cy="-74" rx="21" ry="31" transform="rotate(8 25 -74)" />
          <ellipse cx="66" cy="-30" rx="21" ry="29" transform="rotate(28 66 -30)" />
        </g>
      </>
    );
  },
};

export async function Stars({ rating, count }: { rating: number | null; count?: number }) {
  const t = await getT();
  if (!rating) return <span className="stars soft">{t("No reviews yet")}</span>;
  return (
    <span className="stars">
      <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M10 1.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L10 15.1 4.700 18l1.100-6L1.400 7.800l6-.8z" fill="currentColor" /></svg>
      <b>{rating.toFixed(1)}</b>
      {count !== undefined && <span className="soft">({count})</span>}
      <span className="sr">{t("out of 5")}</span>
    </span>
  );
}
