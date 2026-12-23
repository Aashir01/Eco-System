import type { Metadata } from "next";
import Link from "next/link";
import { EmptyNote } from "@/components/cards";
import { Level } from "@/components/level";
import { APPS, APP_KEYS } from "@/lib/apps";
import { requireUser } from "@/lib/auth";
import { canReview } from "@/lib/booking";
import { bookingsOf, businessesOf, favouritesOf, type BookingView } from "@/lib/data";
import { dayLong, dayShort, STATUS_LABEL, time } from "@/lib/format";
import { openTokensOf } from "@/lib/queue";
import { drifts } from "@/lib/rhythm";
import { titled, getT } from "@/lib/i18n/server";

export const generateMetadata = titled("My bookings");

async function Row({ b }: { b: BookingView }) {
  const t = await getT();
  const a = APPS[b.app];
  return (
    <li className="visit">
      <span className="visit-tab" style={{ background: a.colors.field, color: a.colors.onField, fontFamily: a.font }} data-app={b.app}>{a.name}</span>
      <span className="visit-what"><Link href={`/booking/${b.ref}`}><bdi>{b.service_name}</bdi></Link><small>{t("{place}, with {who}", { place: b.business, who: b.staff_name })}</small></span>
      <span className="visit-when">{dayLong(b.starts_at, b.timezone, t.lang)}<small>{time(b.starts_at, b.timezone)}{t(", ")}<bdi>{b.city}</bdi></small></span>
      <span className="visit-end">{canReview(b) && !b.reviewed ? <Link href={`/booking/${b.ref}#review`}>{t("Leave a review")}</Link> : t(STATUS_LABEL[b.status])}</span>
    </li>
  );
}

export default async function Account() {
  const t = await getT();
  const user = await requireUser("/account");
  const [bookings, favs, biz] = await Promise.all([bookingsOf(user.id), favouritesOf(user.id), businessesOf(user.id)]);
  const now = Date.now();
  const ahead = bookings.filter((b) => +b.ends_at > now && ["pending", "confirmed"].includes(b.status)).reverse();
  const past = bookings.filter((b) => !ahead.includes(b));
  const levels = drifts(bookings, t);
  const tokens = await openTokensOf(user.id);
  return (
    <div className="wrap account">
      <div className="page-head"><h1>{t("Hello, {name}", { name: user.name.split(" ")[0] })}</h1>{biz.length > 0 && <Link className="btn btn-quiet" href="/desk">{t("Business desk")}</Link>}</div>
      {tokens.length > 0 && <section><h2>{t("In a queue now")}</h2><p className="row">{tokens.map((k) => <Link key={k.id} className="chip" href={`/token/${k.id}`}>{t("Token {n} at {place}", { n: k.number, place: k.business })}</Link>)}</p></section>}
      {levels.length > 0 && (
        <section>
          <h2>{t("Your levels")}</h2>
          <ul className="levels">
            {levels.map((d) => {
              const a = APPS[d.app];
              return (
                <li key={d.app} style={{ background: a.colors.field, color: a.colors.onField, "--display": a.font, "--spark": a.colors.spark } as React.CSSProperties} data-app={d.app}>
                  <span className="levels-name">{a.name}</span>
                  <Level value={d.value} size="lg" label={d.text} />
                  <b>{d.text}</b>
                  <span>{d.upcoming ? `${dayShort(d.upcoming.starts_at, d.upcoming.timezone, t.lang)}${t(", ")}${d.upcoming.business}` : t("Last: {service}", { service: d.last.service_name })}</span>
                  {d.upcoming ? <Link href={`/booking/${d.upcoming.ref}`}>{t("See booking")}</Link> : <Link href={`/${d.app}/${d.last.slug}/book?service=${d.last.service_id}`}>{t("Book again")}</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section>
        <h2>{t("Coming up")}</h2>
        {ahead.length ? <ul className="visits">{ahead.map((b) => <Row key={b.id} b={b} />)}</ul> : (
          <EmptyNote title={t("Nothing booked")}><p>{t("Pick an app to get started.")}</p><p className="row">{APP_KEYS.map((k) => <Link key={k} className="chip" href={`/${k}`}><bdi>{APPS[k].name}</bdi></Link>)}</p></EmptyNote>
        )}
      </section>
      {favs.length > 0 && <section><h2>{t("Saved places")}</h2><p className="row">{favs.map((f) => <Link key={f.id} className="chip" href={`/${f.app}/${f.slug}`}><bdi>{f.name}</bdi></Link>)}</p></section>}
      {past.length > 0 && <section><h2>{t("Before")}</h2><ul className="visits visits-past">{past.map((b) => <Row key={b.id} b={b} />)}</ul></section>}
    </div>
  );
}
