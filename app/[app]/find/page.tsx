import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BizCard, EmptyNote } from "@/components/cards";
import { Header } from "@/components/shell";
import { APPS, isApp } from "@/lib/apps";
import { only } from "@/lib/currency";
import { cities, search, SEARCH_LIMIT, type Sort } from "@/lib/data";
import { plural } from "@/lib/format";
import { currencyView } from "@/lib/rates";

type P = { params: Promise<{ app: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { app } = await params;
  return isApp(app) ? { title: `Find a ${APPS[app].pro}` } : {};
}

export default async function Find({ params, searchParams }: P) {
  const { app } = await params;
  if (!isApp(app)) notFound();
  const a = APPS[app];
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string).slice(0, 80) : undefined);
  const category = a.categories.find((c) => c.key === get("category"));
  const within = ({ "1": 1, "3": 3, "7": 7 } as Record<string, number>)[get("within") ?? ""];
  const sort = (["soonest", "rating", "price"] as const).find((s) => s === get("sort")) ?? ("soonest" as Sort);
  const view = await currencyView();
  const [list, towns] = await Promise.all([search({ app, category: category?.key, city: get("city"), text: get("q"), within, sort, rates: view.rates }), cities(app)]);
  return (
    <>
      <div className="find-head">
        <Header app={app} field />
        <main id="main" className="wrap">
          <h1>{category ? category.label : `Find a ${a.pro}`}</h1>
          <form className="filters">
            <label className="field grow"><span>Name, service or street</span><input name="q" type="search" defaultValue={get("q")} maxLength={80} /></label>
            <label className="field"><span>For</span><select name="category" defaultValue={category?.key ?? ""}><option value="">Anything</option>{a.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
            <label className="field"><span>Where</span><select name="city" defaultValue={get("city") ?? ""}><option value="">Any city</option>{towns.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="field"><span>When</span><select name="within" defaultValue={get("within") ?? ""}><option value="">Any time</option><option value="1">Next 24 hours</option><option value="3">Next 3 days</option><option value="7">This week</option></select></label>
            <label className="field"><span>Sort by</span><select name="sort" defaultValue={sort}><option value="soonest">Free soonest</option><option value="rating">Best rated</option><option value="price">Lowest price</option></select></label>
            <button className="btn">Show</button>
          </form>
        </main>
      </div>
      <section className="wrap" aria-label="Results">
        {list.length ? (
          <>
            <p className="soft">{list.length === SEARCH_LIMIT ? `The first ${SEARCH_LIMIT} matches. Pick a city to narrow it down.` : plural(list.length, "match", "matches")}</p>
            <div className="cards">{list.map((b) => <BizCard key={b.id} b={b} view={only(view, b.currency)} category={category?.key} />)}</div>
          </>
        ) : <EmptyNote title="No match yet"><p>Try another city or a wider time.</p><p><Link className="btn" href={`/${app}/find`}>Clear the filters</Link></p></EmptyNote>}
      </section>
    </>
  );
}
