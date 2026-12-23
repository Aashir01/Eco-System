import type { Metadata } from "next";
import Link from "next/link";
import { EmptyNote } from "@/components/cards";
import { Level } from "@/components/level";
import { APPS, APP_KEYS } from "@/lib/apps";
import { requireUser } from "@/lib/auth";
import { canReview } from "@/lib/booking";
import { bookingsOf, businessesOf, favouritesOf, type BookingView } from "@/lib/data";
import { dayLong, dayShort, STATUS_LABEL, time } from "@/lib/format";
import { drifts } from "@/lib/rhythm";

export const metadata: Metadata = { title: "My bookings" };

function Row({ b }: { b: BookingView }) {
  const a = APPS[b.app];
  return (
    <li className="visit">
      <span className="visit-tab" style={{ background: a.colors.field, color: a.colors.onField, fontFamily: a.font }} data-app={b.app}>{a.name}</span>
      <span className="visit-what"><Link href={`/booking/${b.ref}`}>{b.service_name}</Link><small>{b.business}, with {b.staff_name}</small></span>
      <span className="visit-when">{dayLong(b.starts_at, b.timezone)}<small>{time(b.starts_at, b.timezone)}, {b.city}</small></span>
      <span className="visit-end">{canReview(b) && !b.reviewed ? <Link href={`/booking/${b.ref}#review`}>Leave a review</Link> : STATUS_LABEL[b.status]}</span>
    </li>
  );
}

export default async function Account() {
  const user = await requireUser("/account");
  const [bookings, favs, biz] = await Promise.all([bookingsOf(user.id), favouritesOf(user.id), businessesOf(user.id)]);
  const now = Date.now();
  const ahead = bookings.filter((b) => +b.ends_at > now && ["pending", "confirmed"].includes(b.status)).reverse();
  const past = bookings.filter((b) => !ahead.includes(b));
  const levels = drifts(bookings);
  return (
    <div className="wrap account">
      <div className="page-head"><h1>Hello, {user.name.split(" ")[0]}</h1>{biz.length > 0 && <Link className="btn btn-quiet" href="/desk">Business desk</Link>}</div>
      {levels.length > 0 && (
        <section>
          <h2>Your levels</h2>
          <ul className="levels">
            {levels.map((d) => {
              const a = APPS[d.app];
              return (
                <li key={d.app} style={{ background: a.colors.field, color: a.colors.onField, "--display": a.font, "--spark": a.colors.spark } as React.CSSProperties} data-app={d.app}>
                  <span className="levels-name">{a.name}</span>
                  <Level value={d.value} size="lg" label={d.text} />
                  <b>{d.text}</b>
                  <span>{d.upcoming ? `${dayShort(d.upcoming.starts_at, d.upcoming.timezone)}, ${d.upcoming.business}` : `Last: ${d.last.service_name}`}</span>
                  {d.upcoming ? <Link href={`/booking/${d.upcoming.ref}`}>See booking</Link> : <Link href={`/${d.app}/${d.last.slug}/book?service=${d.last.service_id}`}>Book again</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section>
        <h2>Coming up</h2>
        {ahead.length ? <ul className="visits">{ahead.map((b) => <Row key={b.id} b={b} />)}</ul> : (
          <EmptyNote title="Nothing booked"><p>Pick an app to get started.</p><p className="row">{APP_KEYS.map((k) => <Link key={k} className="chip" href={`/${k}`}>{APPS[k].name}</Link>)}</p></EmptyNote>
        )}
      </section>
      {favs.length > 0 && <section><h2>Saved places</h2><p className="row">{favs.map((f) => <Link key={f.id} className="chip" href={`/${f.app}/${f.slug}`}>{f.name}</Link>)}</p></section>}
      {past.length > 0 && <section><h2>Before</h2><ul className="visits visits-past">{past.map((b) => <Row key={b.id} b={b} />)}</ul></section>}
    </div>
  );
}
