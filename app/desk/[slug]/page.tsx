import { DateTime } from "luxon";
import Link from "next/link";
import { deskMove, setStatus } from "@/app/actions/desk";
import { MoveBooking } from "@/components/move";
import { ActButton } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { nextSteps, staffFor } from "@/lib/booking";
import { bookingsAt, pendingAt, type BookingView } from "@/lib/data";
import { db, q } from "@/lib/db";
import { clock, dayLong, dayShort, money, STATUS_LABEL, time } from "@/lib/format";
import { isDate } from "@/lib/slots";
import type { Staff } from "@/lib/types";
import { getT, tFor } from "@/lib/i18n/server";
import { rich, Phone, WhatsApp } from "@/components/rich";
import { baseUrl } from "@/lib/mail";
import { aboutBooking, reach } from "@/lib/whatsapp";
import { plural } from "@/lib/i18n/core";

const PX = 1.5; // per minute

export default async function Diary({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string; b?: string; welcome?: string }> }) {
  const t = await getT();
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
  const words = picked && aboutBooking(picked, picked.customer_lang ? tFor(picked.customer_lang) : t, baseUrl());
  const chat = picked && words ? reach(picked.customer_phone, picked.country, words) : null;
  return (
    <>
      {sp.welcome && <p className="notice">{rich(t, "Your desk is open. Next, add the rest of your <a>services</a> and check your <b>hours</b>.", { a: (w) => <Link href={`${at}/services`}>{w}</Link>, b: (w) => <Link href={`${at}/team`}>{w}</Link> })}</p>}
      {waiting.length > 0 && (
        <section className="waiting"><h2>{plural(t, waiting.length, "{n} request waiting for you", "{n} requests waiting for you")}</h2>
          <ul>{waiting.slice(0, 5).map((b) => <li key={b.id}><Link href={`${at}?date=${DateTime.fromJSDate(b.starts_at, { zone }).toISODate()}&b=${b.ref}`}><b><bdi>{b.customer_name}</bdi></b>{t(", ")}<bdi>{b.service_name}</bdi></Link><span>{dayShort(b.starts_at, zone, t.lang)}{t(", ")}{time(b.starts_at, zone)}</span><span className="row"><ActButton act={setStatus.bind(null, slug, b.ref, "confirmed")} label={t("Accept")} tone="btn" /><ActButton act={setStatus.bind(null, slug, b.ref, "declined")} label={t("Decline")} sure={t("Tell them no?")} /></span></li>)}</ul>
          {waiting.length > 5 && <p className="soft">{t("And {n} more after these.", { n: waiting.length - 5 })}</p>}
        </section>
      )}
      <div className="diary-head">
        <h2>{dayLong(day.toMillis(), zone, t.lang)}</h2>
        <p className="soft">{plural(t, shown.length, "{n} booking", "{n} bookings")}{role === "owner" && t(", worth {money}", { money: money(takings, biz.currency) })}</p>
        <nav className="row" aria-label={t("Change day")}><Link className="step" href={to(-1)} aria-label={t("Day before")}>‹</Link>{iso !== today.toISODate() && <Link className="btn btn-quiet" href={at}>{t("Today")}</Link>}<Link className="step" href={to(1)} aria-label={t("Day after")}>›</Link></nav>
      </div>
      {picked && (
        <aside className="picked" aria-label={t("Selected booking")}>
          <div className="page-head"><h3><bdi>{picked.customer_name}</bdi></h3><Link href={`${at}?date=${iso}`} scroll={false}>{t("Close")}</Link></div>
          <p>{rich(t, "<b>{service}</b> with {who}, {a} to {b}, {money}", { b: (w) => <b>{w}</b> }, { service: picked.service_name, who: picked.staff_name, a: time(picked.starts_at, zone), b: time(picked.ends_at, zone), money: money(picked.price_cents, picked.currency) })}</p>
          {picked.note && <p className="picked-note"><bdi>{picked.note}</bdi></p>}
          <p className="soft">{t(STATUS_LABEL[picked.status])}{t(". ")}{picked.source === "walkin" ? t("Walked in.") : picked.source === "desk" ? t("Added at the desk.") : t("Booked online.")} {picked.customer_phone && <Phone n={picked.customer_phone} />} {picked.customer_email && <a href={`mailto:${picked.customer_email}`} dir="ltr">{picked.customer_email}</a>}</p>
          <div className="row">{nextSteps(picked).map((n, i) => <ActButton key={n.to} act={setStatus.bind(null, slug, picked.ref, n.to)} label={t(n.label)} tone={i ? "btn btn-quiet" : "btn"} sure={["cancelled", "declined", "no_show"].includes(n.to) ? t("Are you sure?") : undefined} />)}
            {canMove && <MoveBooking key={`${picked.ref}${+picked.starts_at}`} refCode={picked.ref} service={picked.service_id} zone={zone} city={biz.city} current={movers.some((m) => m.id === picked.staff_id) ? picked.staff_id : movers[0]?.id} staff={movers.map(({ id, name }) => ({ id, name }))} action={deskMove.bind(null, slug, picked.ref)} />}
            {chat && <WhatsApp href={chat} label={t("Message on WhatsApp")} />}</div>
        </aside>
      )}
      <div className="scroll">
        <div className="diary" style={{ "--cols": columns.length, "--h": `${(close - open) * PX}px`, "--hour": `${60 * PX}px` } as React.CSSProperties}>
          <div className="diary-names"><span />{columns.map((s) => <b key={s.id}><bdi>{s.name}</bdi></b>)}</div>
          <div className="diary-body">
            <div className="diary-hours">{Array.from({ length: (close - open) / 60 }, (_, i) => <span key={i}>{clock(open + i * 60)}</span>)}</div>
            {columns.map((s) => {
              const away = off.find((o) => o.staff_id === s.id);
              return (
                <div key={s.id} className="lane">
                  {!away && hours.filter((h) => h.staff_id === s.id).map((h) => <span key={h.start_min} className="shift" style={{ top: (h.start_min - open) * PX, height: (h.end_min - h.start_min) * PX }} />)}
                  {away && <p className="away">{away.reason || t("Away")}</p>}
                  {iso === today.toISODate() && nowMin > open && nowMin < close && <span className="now" style={{ top: (nowMin - open) * PX }} />}
                  {shown.filter((b) => b.staff_id === s.id).map((b) => (
                    <Link key={b.id} scroll={false} href={`${at}?date=${iso}&b=${b.ref}`} className={`block block-${b.status}`} aria-current={b.ref === sp.b || undefined}
                      style={{ top: (min(b.starts_at) - open) * PX, height: Math.max(22, ((+b.ends_at - +b.starts_at) / 60_000) * PX - 2) }}>
                      <b>{time(b.starts_at, zone)} <bdi>{b.customer_name}</bdi></b><span><bdi>{b.service_name}</bdi></span>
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
