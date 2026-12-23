import Link from "next/link";
import type { View } from "@/lib/currency";
import type { Listing } from "@/lib/data";
import { dayShort, isoDay, plural, time, whereIs } from "@/lib/format";
import { Plate, Stars } from "./art";
import { Price } from "./price";

export const AUDIENCE = { women: "Women only", men: "Men only" };

export function nextLabel(ms: number, zone: string) {
  const today = isoDay(Date.now(), zone), tomorrow = isoDay(Date.now() + 864e5, zone), day = isoDay(ms, zone);
  return `${day === today ? "Today" : day === tomorrow ? "Tomorrow" : dayShort(ms, zone)}, ${time(ms, zone)}`;
}

export function BizCard({ b, view, category, women }: { b: Listing; view: View; category?: string; women?: boolean }) {
  const ask = new URLSearchParams({ ...(category && { category }), ...(women && { with: "women" }) }).toString();
  const extra = b.service_names.length - 2;
  return (
    <article className="card">
      {b.cover ? <img className="plate" src={`/api/photo/${b.cover}`} alt="" loading="lazy" /> : <Plate app={b.app} name={b.name} />}
      <div className="card-body">
        <h3><Link href={`/${b.app}/${b.slug}${ask && `?${ask}`}`}>{b.name}</Link></h3>
        <p>{b.tagline}</p>
        <p className="card-meta"><Stars rating={b.rating} count={b.reviews} /><span>{whereIs(b)}{b.km !== null && `, ${b.km < 1 ? "under 1 km" : `about ${Math.round(b.km)} km`} away`}</span>{b.audience !== "everyone" && <span className="tag">{AUDIENCE[b.audience]}</span>}</p>
        {b.service_names.length > 0 && <p className="soft small">{b.service_names.slice(0, 2).join(", ")}{extra > 0 && ` and ${plural(extra, "more", "more")}`}</p>}
      </div>
      <p className="card-end">
        <span>{b.next ? <><span className="soft">Next free</span> <b>{nextLabel(b.next, b.timezone)}</b></> : <span className="soft">Full for the next week</span>}</span>
        {b.from_cents !== null && <span>from <b><Price cents={b.from_cents} currency={b.currency} view={view} /></b></span>}
      </p>
    </article>
  );
}

export function EmptyNote({ children, title }: { title: string; children?: React.ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{children}</div>;
}
