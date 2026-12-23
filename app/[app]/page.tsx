import Link from "next/link";
import { notFound } from "next/navigation";
import { BizCard } from "@/components/cards";
import { Finder } from "@/components/finders";
import { Header } from "@/components/shell";
import { APPS, isApp } from "@/lib/apps";
import { only } from "@/lib/currency";
import { places, search } from "@/lib/data";
import { currencyView } from "@/lib/rates";

export default async function AppHome({ params }: { params: Promise<{ app: string }> }) {
  const { app } = await params;
  if (!isApp(app)) notFound();
  const a = APPS[app];
  const view = await currencyView();
  const [{ list: soon }, towns] = await Promise.all([search({ app, sort: "soonest", size: 6, currency: view.code }), places(app)]);
  return (
    <>
      <div className="hero">
        <Header app={app} field />
        <main id="main" className="wrap hero-in">
          <div className="hero-words"><h1>{a.headline}</h1><p>{a.lede}</p></div>
          <Finder app={app} />
        </main>
      </div>
      <section className="wrap">
        <h2>What are you after?</h2>
        <ul className="cats">{a.categories.map((c) => <li key={c.key}><Link href={`/${app}/find?category=${c.key}`}>{c.label}</Link></li>)}</ul>
      </section>
      {soon.length > 0 && (
        <section className="wrap">
          <div className="page-head"><h2>Free soonest</h2><Link href={`/${app}/find`}>All {a.places}</Link></div>
          <div className="cards">{soon.map((b) => <BizCard key={b.id} b={b} view={only(view, b.currency)} />)}</div>
          {towns.length > 1 && <p className="row towns"><span>Browse by city:</span>{towns.map((t) => <Link key={t.city} className="chip" href={`/${app}/find?city=${encodeURIComponent(t.city)}`}>{t.city}</Link>)}</p>}
        </section>
      )}
      <section className="pro-band"><div className="wrap"><h2>Are you a {a.pro}?</h2><p>{a.forPros}</p><p><Link className="btn" href={`/business/new?app=${app}`}>Join {a.name}</Link></p></div></section>
    </>
  );
}
