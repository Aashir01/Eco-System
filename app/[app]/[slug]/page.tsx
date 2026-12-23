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
import { plural } from "@/lib/i18n/core";
import { openTokenOf, queueOf, takingNow } from "@/lib/queue";
import { currencyView } from "@/lib/rates";
import { getT } from "@/lib/i18n/server";
import { Phone } from "@/components/rich";

type P = { params: Promise<{ app: string; slug: string }>; searchParams: Promise<{ category?: string; with?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { app, slug } = await params;
  const p = isApp(app) ? await profile(app, slug) : null;
  return p?.biz.status === "live" ? { title: `${p.biz.name}, ${p.biz.city}`, description: p.biz.tagline } : {};
}

export default async function Profile({ params, searchParams }: P) {
  const t = await getT();
  const { app, slug } = await params;
  if (!isApp(app)) notFound();
  const [p, user, sp, all] = await Promise.all([profile(app, slug), currentUser(), searchParams, currencyView()]);
  if (!p) notFound();
  const { category } = sp;
  const { biz, services, staff, hours, reviews, photos } = p;
  const runs = !!(await deskRole(user, biz));
  if (biz.status !== "live" && !runs) notFound();
  const fav = user ? await isFavourite(user.id, biz.id) : false;
  const line = biz.walkins && biz.status === "live" ? await queueOf(biz) : null;
  const token = line && user ? await openTokenOf(biz, user.id) : null;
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
        {biz.status !== "live" && <p className="notice">{t("Only you can see this page until the listing is approved.")}</p>}
        <div className="profile-head">
          {photos[0] ? <img className="plate" src={`/api/photo/${photos[0].id}?size=large`} width={photos[0].width} height={photos[0].height} alt={biz.name} /> : <Plate app={app} name={biz.name} />}
          <div>
            <h1><bdi>{biz.name}</bdi></h1>
            <p className="lede"><bdi>{biz.tagline}</bdi></p>
            <p className="card-meta"><Stars rating={p.rating} count={p.count} /><span><bdi>{whereIs(biz)}</bdi></span>{biz.audience !== "everyone" && <span className="tag">{t(AUDIENCE[biz.audience])}</span>}</p>
            <div className="row">
              <Link className="btn" href={`${path}/book?${ask({ category })}`}>{t("Book")}</Link>
              {line && <Link className="btn btn-quiet" href={token ? `/token/${token.id}` : `${path}/queue`}>{token ? t("See your token") : t("Take a token")}</Link>}
              <form action={toggleFavourite.bind(null, biz.id, path)}><button className="btn btn-quiet" aria-pressed={fav}>{fav ? t("Saved") : t("Save")}</button></form>
            </div>
            {line && <p className="soft">{takingNow(biz, line) ? line.waiting.length ? plural(t, line.waiting.length, "Walk in today: {n} person waiting", "Walk in today: {n} people waiting") : t("Walk in today: nobody waiting") : t("They take walk-ins, but not right now.")}</p>}
          </div>
        </div>
        {photos.length > 1 && <ul className="gallery" aria-label={t("Photos")}>{photos.slice(1).map((x, i) => <li key={x.id}><a href={`/api/photo/${x.id}?size=large`}><img src={`/api/photo/${x.id}`} width={x.width} height={x.height} alt={t("{name}, photo {n}", { name: biz.name, n: i + 2 })} loading="lazy" /></a></li>)}</ul>}
        <div className="profile-grid">
          <div>
            <section>
              <h2>{t("Services")}</h2>
              {converted && <p className="soft">{t("You pay in {currency} at the visit. The {view} prices are a guide, using rates from {day}.", { currency: biz.currency, view: view.code, day: dayShort(new Date(view.asOf), "utc", t.lang) })}</p>}
              {services.length === 0 && <p className="soft">{t("Nothing listed yet.")}</p>}
              {cats.map((c) => (
                <div key={c} className="menu">
                  <h3>{t(categoryLabel(app, c))}</h3>
                  <ul>{services.filter((s) => s.category === c).map((s) => (
                    <li key={s.id}>
                      <span><b><bdi>{s.name}</bdi></b><small><bdi>{s.description}</bdi></small></span>
                      <span className="menu-end"><b><Price cents={s.price_cents} currency={biz.currency} view={view} /></b><small>{converted && s.price_cents > 0 && `${money(s.price_cents, biz.currency)}${t(", ")}`}{duration(s.duration_min, t)}</small></span>
                      <Link className="btn btn-quiet" href={`${path}/book?${ask({ service: s.id })}`} aria-label={t("Book {name}", { name: s.name })}>{t("Book")}</Link>
                    </li>
                  ))}</ul>
                </div>
              ))}
            </section>
            {biz.ask_public && biz.status === "live" && assistantReady() && <PublicAsk slug={slug} name={biz.name} />}
            <section>
              <h2>{t("What people said")}</h2>
              {reviews.length ? <ul className="reviews">{reviews.map((r) => (
                <li key={r.id}><p className="card-meta"><Stars rating={r.rating} /><span className="soft"><bdi>{r.author}</bdi>{t(", ")}{monthYear(r.created_at, t.lang)}{t(", ")}<bdi>{r.service_name}</bdi></span></p>{r.body && <p><bdi>{r.body}</bdi></p>}{r.reply && <p className="reply"><b><bdi>{biz.name}</bdi>:</b> <bdi>{r.reply}</bdi></p>}</li>
              ))}</ul> : <p className="soft">{t("No reviews yet. Only people who've been can leave one.")}</p>}
            </section>
          </div>
          <aside>
            {biz.about && <section><h2>{t("About")}</h2><p><bdi>{biz.about}</bdi></p></section>}
            <section><h2>{t("Team")}</h2><ul className="team">{staff.map((s) => <li key={s.id}><b><bdi>{s.name}</bdi></b><small><bdi>{s.title}</bdi></small>{s.bio && <p><bdi>{s.bio}</bdi></p>}<Link href={`${path}/book?staff=${s.id}`}>{t("Book with {name}", { name: s.name.split(" ")[0] })}</Link></li>)}</ul></section>
            <section><h2>{t("Open")}</h2><table className="hours"><tbody>{WEEKDAYS.map((d, i) => { const h = hours.find((x) => x.weekday === i + 1); return <tr key={d}><th scope="row">{t(d)}</th><td>{h ? t("{a} to {b}", { a: clock(h.opens), b: clock(h.closes) }) : t("Closed")}</td></tr>; })}</tbody></table></section>
            <section><h2>{t("Find them")}</h2><p><bdi>{biz.address}</bdi><br />{biz.area && <><bdi>{biz.area}</bdi>{t(", ")}</>}<bdi>{biz.city}</bdi>{t(", ")}<bdi>{biz.country}</bdi><br /><a href={map} target="_blank" rel="noreferrer">{t("Open in Google Maps")}</a><br />{biz.phone && <Phone n={biz.phone} />}</p>{APPS[app].licence && biz.licence && <p className="soft small">{t(APPS[app].licence!)}: <bdi>{biz.licence}</bdi></p>}</section>
          </aside>
        </div>
      </main>
    </>
  );
}
