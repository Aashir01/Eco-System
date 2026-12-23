import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toggleFavourite } from "@/app/actions/booking";
import { Plate, Stars } from "@/components/art";
import { AUDIENCE } from "@/components/cards";
import { PublicAsk } from "@/components/assistant";
import { Price } from "@/components/price";
import { Header } from "@/components/shell";
import { APPS, categoryLabel, isApp } from "@/lib/apps";
import { assistantReady } from "@/lib/assistant/model";
import { currentUser, deskRole } from "@/lib/auth";
import { about, only } from "@/lib/currency";
import { isFavourite, profile } from "@/lib/data";
import { clock, dayShort, duration, money, monthYear, WEEKDAYS, whereIs } from "@/lib/format";
import { currencyView } from "@/lib/rates";

type P = { params: Promise<{ app: string; slug: string }>; searchParams: Promise<{ category?: string; with?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { app, slug } = await params;
  const p = isApp(app) ? await profile(app, slug) : null;
  return p?.biz.status === "live" ? { title: `${p.biz.name}, ${p.biz.city}`, description: p.biz.tagline } : {};
}

export default async function Profile({ params, searchParams }: P) {
  const { app, slug } = await params;
  if (!isApp(app)) notFound();
  const [p, user, sp, all] = await Promise.all([profile(app, slug), currentUser(), searchParams, currencyView()]);
  if (!p) notFound();
  const { category } = sp;
  const { biz, services, staff, hours, reviews, photos } = p;
  const runs = !!(await deskRole(user, biz));
  if (biz.status !== "live" && !runs) notFound();
  const fav = user ? await isFavourite(user.id, biz.id) : false;
  const path = `/${app}/${slug}`;
  const view = only(all, biz.currency);
  const converted = about(100, biz.currency, view) !== null;
  const ask = (o: Record<string, string | undefined>) => new URLSearchParams(Object.entries({ ...(sp.with === "women" && { staff: "women" }), ...o }).filter((e): e is [string, string] => !!e[1])).toString();
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(biz.lat !== null && biz.lng !== null ? `${biz.lat},${biz.lng}` : `${biz.name}, ${whereIs(biz)}`)}`;
  const cats = [...new Set(services.map((s) => s.category))].sort((a, b) => +(b === category) - +(a === category));
  return (
    <>
      <Header app={app} />
      <main id="main" className="wrap profile">
        {biz.status !== "live" && <p className="notice">Only you can see this page until the listing is approved.</p>}
        <div className="profile-head">
          {photos[0] ? <img className="plate" src={`/api/photo/${photos[0].id}?size=large`} width={photos[0].width} height={photos[0].height} alt={biz.name} /> : <Plate app={app} name={biz.name} />}
          <div>
            <h1>{biz.name}</h1>
            <p className="lede">{biz.tagline}</p>
            <p className="card-meta"><Stars rating={p.rating} count={p.count} /><span>{whereIs(biz)}</span>{biz.audience !== "everyone" && <span className="tag">{AUDIENCE[biz.audience]}</span>}</p>
            <div className="row">
              <Link className="btn" href={`${path}/book?${ask({ category })}`}>Book</Link>
              <form action={toggleFavourite.bind(null, biz.id, path)}><button className="btn btn-quiet" aria-pressed={fav}>{fav ? "Saved" : "Save"}</button></form>
            </div>
          </div>
        </div>
        {photos.length > 1 && <ul className="gallery" aria-label="Photos">{photos.slice(1).map((x, i) => <li key={x.id}><a href={`/api/photo/${x.id}?size=large`}><img src={`/api/photo/${x.id}`} width={x.width} height={x.height} alt={`${biz.name}, photo ${i + 2}`} loading="lazy" /></a></li>)}</ul>}
        <div className="profile-grid">
          <div>
            <section>
              <h2>Services</h2>
              {converted && <p className="soft">You pay in {biz.currency} at the visit. The {view.code} prices are a guide, using rates from {dayShort(new Date(view.asOf), "utc")}.</p>}
              {services.length === 0 && <p className="soft">Nothing listed yet.</p>}
              {cats.map((c) => (
                <div key={c} className="menu">
                  <h3>{categoryLabel(app, c)}</h3>
                  <ul>{services.filter((s) => s.category === c).map((s) => (
                    <li key={s.id}>
                      <span><b>{s.name}</b><small>{s.description}</small></span>
                      <span className="menu-end"><b><Price cents={s.price_cents} currency={biz.currency} view={view} /></b><small>{converted && s.price_cents > 0 && `${money(s.price_cents, biz.currency)}, `}{duration(s.duration_min)}</small></span>
                      <Link className="btn btn-quiet" href={`${path}/book?${ask({ service: s.id })}`} aria-label={`Book ${s.name}`}>Book</Link>
                    </li>
                  ))}</ul>
                </div>
              ))}
            </section>
            {biz.ask_public && biz.status === "live" && assistantReady() && <PublicAsk slug={slug} name={biz.name} />}
            <section>
              <h2>What people said</h2>
              {reviews.length ? <ul className="reviews">{reviews.map((r) => (
                <li key={r.id}><p className="card-meta"><Stars rating={r.rating} /><span className="soft">{r.author}, {monthYear(r.created_at)}, {r.service_name}</span></p>{r.body && <p>{r.body}</p>}{r.reply && <p className="reply"><b>{biz.name}:</b> {r.reply}</p>}</li>
              ))}</ul> : <p className="soft">No reviews yet. Only people who've been can leave one.</p>}
            </section>
          </div>
          <aside>
            {biz.about && <section><h2>About</h2><p>{biz.about}</p></section>}
            <section><h2>Team</h2><ul className="team">{staff.map((s) => <li key={s.id}><b>{s.name}</b><small>{s.title}</small>{s.bio && <p>{s.bio}</p>}<Link href={`${path}/book?staff=${s.id}`}>Book with {s.name.split(" ")[0]}</Link></li>)}</ul></section>
            <section><h2>Open</h2><table className="hours"><tbody>{WEEKDAYS.map((d, i) => { const h = hours.find((x) => x.weekday === i + 1); return <tr key={d}><th scope="row">{d}</th><td>{h ? `${clock(h.opens)} to ${clock(h.closes)}` : "Closed"}</td></tr>; })}</tbody></table></section>
            <section><h2>Find them</h2><p>{biz.address}<br />{biz.area && <>{biz.area}, </>}{biz.city}, {biz.country}<br /><a href={map} target="_blank" rel="noreferrer">Open in Google Maps</a><br />{biz.phone && <a href={`tel:${biz.phone.replace(/[^\d+]/g, "")}`}>{biz.phone}</a>}</p>{APPS[app].licence && biz.licence && <p className="soft small">{APPS[app].licence}: {biz.licence}</p>}</section>
          </aside>
        </div>
      </main>
    </>
  );
}
