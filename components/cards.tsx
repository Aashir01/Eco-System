import Link from "next/link";
import type { View } from "@/lib/currency";
import type { Listing } from "@/lib/data";
import { dayShort, isoDay, time, whereIs } from "@/lib/format";
import { Plate, Stars } from "./art";
import { Price } from "./price";
import { mark, type T } from "@/lib/i18n/core";
import { getT } from "@/lib/i18n/server";
import { rich } from "./rich";

export const AUDIENCE = { women: mark("Women only"), men: mark("Men only") };

export function nextLabel(ms: number, zone: string, t: T) {
  const today = isoDay(Date.now(), zone), tomorrow = isoDay(Date.now() + 864e5, zone), day = isoDay(ms, zone);
  return `${day === today ? t("Today") : day === tomorrow ? t("Tomorrow") : dayShort(ms, zone, t.lang)}${t(", ")}${time(ms, zone)}`;
}

export async function BizCard({ b, view, category, women }: { b: Listing; view: View; category?: string; women?: boolean }) {
  const t = await getT();
  const ask = new URLSearchParams({ ...(category && { category }), ...(women && { with: "women" }) }).toString();
  const extra = b.service_names.length - 2;
  return (
    <article className="card">
      {b.cover ? <img className="plate" src={`/api/photo/${b.cover}`} alt="" loading="lazy" /> : <Plate app={b.app} name={b.name} />}
      <div className="card-body">
        <h3><Link href={`/${b.app}/${b.slug}${ask && `?${ask}`}`}><bdi>{b.name}</bdi></Link></h3>
        <p><bdi>{b.tagline}</bdi></p>
        <p className="card-meta"><Stars rating={b.rating} count={b.reviews} /><span><bdi>{whereIs(b)}</bdi>{b.km !== null && `${t(", ")}${b.km < 1 ? t("under 1 km away") : t("about {n} km away", { n: Math.round(b.km) })}`}</span>{b.audience !== "everyone" && <span className="tag">{t(AUDIENCE[b.audience])}</span>}{b.walkins && <span className="tag">{t("Takes walk-ins")}</span>}</p>
        {b.service_names.length > 0 && <p className="soft small">{b.service_names.slice(0, 2).join(", ")}{extra > 0 && ` ${t("and {n} more", { n: extra })}`}</p>}
      </div>
      <p className="card-end">
        <span>{b.next ? <><span className="soft">{t("Next free")}</span> <b>{nextLabel(b.next, b.timezone, t)}</b></> : <span className="soft">{t("Full for the next week")}</span>}</span>
        {b.from_cents !== null && <span>{rich(t, "from {price}", { price: <b><Price cents={b.from_cents} currency={b.currency} view={view} /></b> })}</span>}
      </p>
    </article>
  );
}

export function EmptyNote({ children, title }: { title: string; children?: React.ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{children}</div>;
}
