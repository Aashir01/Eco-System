import { DateTime } from "luxon";
import Link from "next/link";
import { deskMove, setStatus } from "@/app/actions/desk";
import { MoveBooking } from "@/components/move";
import { ActButton } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { nextSteps, staffFor } from "@/lib/booking";
import { bookingsAt, pendingAt, type BookingView } from "@/lib/data";
import { db, q } from "@/lib/db";
import { clock, dayShort, money, plural, STATUS_LABEL, time } from "@/lib/format";
import { isDate } from "@/lib/slots";
import type { Staff } from "@/lib/types";

const PX = 1.5; // per minute

export default async function Diary({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string; b?: string; welcome?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const { biz, role } = await requireBusiness(slug);
  const zone = biz.timezone;
  const today = DateTime.now().setZone(zone).startOf("day");
  const day = isDate(sp.date) ? DateTime.fromISO(sp.date, { zone }) : today;
  const span = [day.toISO()!, day.plus({ days: 1 }).toISO()!] as const;
  const [all, waiting, staff, hours, off] = await Promise.all([
    bookingsAt(biz.id, ...span),
    pendingAt(biz.id),
    q<Staff>("select * from staff where business_id = $1 order by sort, name", [biz.id]),
    q<{ staff_id: string; start_min: number; end_min: number }>("select h.* from staff_hours h join staff s on s.id = h.staff_id where s.business_id = $1 and h.weekday = $2", [biz.id, day.weekday]),
    q<{ staff_id: string; reason: string }>("select t.staff_id, t.reason from time_off t join staff s on s.id = t.staff_id where s.business_id = $1 and t.starts_at < $3 and t.ends_at > $2", [biz.id, ...span]),
  ]);
  const shown = all.filter((b) => !["cancelled", "declined"].includes(b.status));
  const columns = staff.filter((s) => s.active || shown.some((b) => b.staff_id === s.id));
  const min = (d: Date) => { const x = DateTime.fromJSDate(d, { zone }); return x.hour * 60 + x.minute; };
  const end = (b: BookingView) => min(b.starts_at) + (+b.ends_at - +b.starts_at) / 60_000;
  const open = Math.floor(Math.min(540, ...hours.map((h) => h.start_min), ...shown.map((b) => min(b.starts_at))) / 60) * 60;
  const close = Math.ceil(Math.max(1020, ...hours.map((h) => h.end_min), ...shown.map(end)) / 60) * 60;
  const picked = [...all, ...waiting].find((b) => b.ref === sp.b);
  const canMove = picked && ["pending", "confirmed"].includes(picked.status);
  const movers = canMove ? await staffFor(await db(), picked.service_id) : [];
  const iso = day.toISODate()!;
  const at = `/desk/${slug}`;
  const now = DateTime.now().setZone(zone);
  const nowMin = now.hour * 60 + now.minute;
  const takings = shown.filter((b) => b.status !== "no_show").reduce((s, b) => s + b.price_cents, 0);
  const to = (n: number) => `${at}?date=${day.plus({ days: n }).toISODate()}`;
  return (
    <>
      {sp.welcome && <p className="notice">Your desk is open. Next, add the rest of your <Link href={`${at}/services`}>services</Link> and check your <Link href={`${at}/team`}>hours</Link>.</p>}
      {waiting.length > 0 && (
        <section className="waiting"><h2>{plural(waiting.length, "request")} waiting for you</h2>
          <ul>{waiting.slice(0, 5).map((b) => <li key={b.id}><Link href={`${at}?date=${DateTime.fromJSDate(b.starts_at, { zone }).toISODate()}&b=${b.ref}`}><b>{b.customer_name}</b>, {b.service_name}</Link><span>{dayShort(b.starts_at, zone)}, {time(b.starts_at, zone)}</span><span className="row"><ActButton act={setStatus.bind(null, slug, b.ref, "confirmed")} label="Accept" tone="btn" /><ActButton act={setStatus.bind(null, slug, b.ref, "declined")} label="Decline" sure="Tell them no?" /></span></li>)}</ul>
          {waiting.length > 5 && <p className="soft">And {waiting.length - 5} more after these.</p>}
        </section>
      )}
      <div className="diary-head">
        <h2>{day.setLocale("en-GB").toFormat("cccc d LLLL")}</h2>
        <p className="soft">{plural(shown.length, "booking")}{role === "owner" && `, worth ${money(takings, biz.currency)}`}</p>
        <nav className="row" aria-label="Change day"><Link className="step" href={to(-1)} aria-label="Day before">‹</Link>{iso !== today.toISODate() && <Link className="btn btn-quiet" href={at}>Today</Link>}<Link className="step" href={to(1)} aria-label="Day after">›</Link></nav>
      </div>
      {picked && (
        <aside className="picked" aria-label="Selected booking">
          <div className="page-head"><h3>{picked.customer_name}</h3><Link href={`${at}?date=${iso}`} scroll={false}>Close</Link></div>
          <p><b>{picked.service_name}</b> with {picked.staff_name}, {time(picked.starts_at, zone)} to {time(picked.ends_at, zone)}, {money(picked.price_cents, picked.currency)}</p>
          {picked.note && <p className="picked-note">{picked.note}</p>}
          <p className="soft">{STATUS_LABEL[picked.status]}. {picked.source === "desk" ? "Added at the desk." : "Booked online."} {picked.customer_phone && <a href={`tel:${picked.customer_phone.replace(/[^\d+]/g, "")}`}>{picked.customer_phone}</a>} {picked.customer_email && <a href={`mailto:${picked.customer_email}`}>{picked.customer_email}</a>}</p>
          <div className="row">{nextSteps(picked).map((n, i) => <ActButton key={n.to} act={setStatus.bind(null, slug, picked.ref, n.to)} label={n.label} tone={i ? "btn btn-quiet" : "btn"} sure={["cancelled", "declined", "no_show"].includes(n.to) ? "Are you sure?" : undefined} />)}
            {canMove && <MoveBooking key={`${picked.ref}${+picked.starts_at}`} refCode={picked.ref} service={picked.service_id} zone={zone} city={biz.city} current={movers.some((m) => m.id === picked.staff_id) ? picked.staff_id : movers[0]?.id} staff={movers.map(({ id, name }) => ({ id, name }))} action={deskMove.bind(null, slug, picked.ref)} />}</div>
        </aside>
      )}
      <div className="scroll">
        <div className="diary" style={{ "--cols": columns.length, "--h": `${(close - open) * PX}px`, "--hour": `${60 * PX}px` } as React.CSSProperties}>
          <div className="diary-names"><span />{columns.map((s) => <b key={s.id}>{s.name}</b>)}</div>
          <div className="diary-body">
            <div className="diary-hours">{Array.from({ length: (close - open) / 60 }, (_, i) => <span key={i}>{clock(open + i * 60)}</span>)}</div>
            {columns.map((s) => {
              const away = off.find((o) => o.staff_id === s.id);
              return (
                <div key={s.id} className="lane">
                  {!away && hours.filter((h) => h.staff_id === s.id).map((h) => <span key={h.start_min} className="shift" style={{ top: (h.start_min - open) * PX, height: (h.end_min - h.start_min) * PX }} />)}
                  {away && <p className="away">{away.reason || "Away"}</p>}
                  {iso === today.toISODate() && nowMin > open && nowMin < close && <span className="now" style={{ top: (nowMin - open) * PX }} />}
                  {shown.filter((b) => b.staff_id === s.id).map((b) => (
                    <Link key={b.id} scroll={false} href={`${at}?date=${iso}&b=${b.ref}`} className={`block block-${b.status}`} aria-current={b.ref === sp.b || undefined}
                      style={{ top: (min(b.starts_at) - open) * PX, height: Math.max(22, ((+b.ends_at - +b.starts_at) / 60_000) * PX - 2) }}>
                      <b>{time(b.starts_at, zone)} {b.customer_name}</b><span>{b.service_name}</span>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
