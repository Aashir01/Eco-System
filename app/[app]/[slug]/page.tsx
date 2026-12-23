import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toggleFavourite } from "@/app/actions/booking";
import { Plate, Stars } from "@/components/art";
import { Header } from "@/components/shell";
import { APPS, categoryLabel, isApp } from "@/lib/apps";
import { currentUser } from "@/lib/auth";
import { isFavourite, profile } from "@/lib/data";
import { clock, duration, money, monthYear, WEEKDAYS } from "@/lib/format";

type P = { params: Promise<{ app: string; slug: string }>; searchParams: Promise<{ category?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { app, slug } = await params;
  const p = isApp(app) ? await profile(app, slug) : null;
  return p?.biz.status === "live" ? { title: `${p.biz.name}, ${p.biz.city}`, description: p.biz.tagline } : {};
}

export default async function Profile({ params, searchParams }: P) {
  const { app, slug } = await params;
  if (!isApp(app)) notFound();
  const [p, user, { category }] = await Promise.all([profile(app, slug), currentUser(), searchParams]);
  if (!p) notFound();
  const { biz, services, staff, hours, reviews } = p;
  const runs = !!user && (user.id === biz.owner_id || user.role === "admin");
  if (biz.status !== "live" && !runs) notFound();
  const fav = user ? await isFavourite(user.id, biz.id) : false;
  const path = `/${app}/${slug}`;
  const cats = [...new Set(services.map((s) => s.category))].sort((a, b) => +(b === category) - +(a === category));
  return (
    <>
      <Header app={app} />
      <main id="main" className="wrap profile">
        {biz.status !== "live" && <p className="notice">Only you can see this page until the listing is approved.</p>}
        <div className="profile-head">
          <Plate app={app} name={biz.name} />
          <div>
            <h1>{biz.name}</h1>
            <p className="lede">{biz.tagline}</p>
            <p className="card-meta"><Stars rating={p.rating} count={p.count} /><span>{biz.address}, {biz.city}</span></p>
            <div className="row">
              <Link className="btn" href={`${path}/book${category ? `?category=${encodeURIComponent(category)}` : ""}`}>Book</Link>
              <form action={toggleFavourite.bind(null, biz.id, path)}><button className="btn btn-quiet" aria-pressed={fav}>{fav ? "Saved" : "Save"}</button></form>
            </div>
          </div>
        </div>
        <div className="profile-grid">
          <div>
            <section>
              <h2>Services</h2>
              {services.length === 0 && <p className="soft">Nothing listed yet.</p>}
              {cats.map((c) => (
                <div key={c} className="menu">
                  <h3>{categoryLabel(app, c)}</h3>
                  <ul>{services.filter((s) => s.category === c).map((s) => (
                    <li key={s.id}>
                      <span><b>{s.name}</b><small>{s.description}</small></span>
                      <span className="menu-end"><b>{s.price_cents ? money(s.price_cents, biz.currency) : "Free"}</b><small>{duration(s.duration_min)}</small></span>
                      <Link className="btn btn-quiet" href={`${path}/book?service=${s.id}`} aria-label={`Book ${s.name}`}>Book</Link>
                    </li>
                  ))}</ul>
                </div>
              ))}
            </section>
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
            <section><h2>Find them</h2><p>{biz.address}<br />{biz.city}, {biz.country}<br />{biz.phone && <a href={`tel:${biz.phone.replace(/[^\d+]/g, "")}`}>{biz.phone}</a>}</p>{APPS[app].licence && biz.licence && <p className="soft small">{APPS[app].licence}: {biz.licence}</p>}</section>
          </aside>
        </div>
      </main>
    </>
  );
}
