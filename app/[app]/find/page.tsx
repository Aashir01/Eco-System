import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BizCard, EmptyNote } from "@/components/cards";
import { NearMe } from "@/components/near-me";
import { Header } from "@/components/shell";
import { APPS, isApp } from "@/lib/apps";
import { only } from "@/lib/currency";
import { MAX_MATCHES, PAGE, places, search, SORTS } from "@/lib/data";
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
  const spot = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(get("near") ?? "");
  const near = spot ? { lat: Number(spot[1]), lng: Number(spot[2]) } : undefined;
  const asked = SORTS.find((s) => s === get("sort"));
  const sort = asked && (asked !== "near" || near) ? asked : near ? "near" : "soonest";
  const page = Math.min(Math.max(Math.trunc(Number(get("page"))) || 1, 1), MAX_MATCHES);
  const women = get("women") === "1", womenOnly = get("ladies") === "1";
  const [city, area] = (get("city") ?? "").split("|").map((s) => s || undefined);
  const view = await currencyView();
  const [{ list, total, capped }, towns] = await Promise.all([
    search({ app, category: category?.key, city, area, text: get("q"), within, sort, near, women, womenOnly, page, rates: view.rates, currency: view.code }), places(app),
  ]);
  const kept = Object.fromEntries(["q", "category", "city", "within", "women", "ladies"].flatMap((k) => { const v = get(k); return v ? [[k, v]] : []; }));
  const all = { ...kept, ...(get("sort") && { sort }), ...(near && { near: get("near")! }) };
  const pages = Math.ceil(total / PAGE);
  const to = (n: number) => `/${app}/find?${new URLSearchParams({ ...all, page: String(n) })}`;
  return (
    <>
      <div className="find-head">
        <Header app={app} field />
        <main id="main" className="wrap">
          <h1>{category ? category.label : `Find a ${a.pro}`}</h1>
          <form className="filters">
            <label className="field grow"><span>Name, service or street</span><input name="q" type="search" defaultValue={get("q")} maxLength={80} /></label>
            <label className="field"><span>For</span><select name="category" defaultValue={category?.key ?? ""}><option value="">Anything</option>{a.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
            <label className="field"><span>Where</span><select name="city" defaultValue={get("city") ?? ""}><option value="">Anywhere</option>{towns.map((t) => <optgroup key={t.city} label={t.city}><option value={t.city}>All of {t.city}</option>{t.areas.map((x) => <option key={x} value={`${t.city}|${x}`}>{x}</option>)}</optgroup>)}</select></label>
            <label className="field"><span>When</span><select name="within" defaultValue={get("within") ?? ""}><option value="">Any time</option><option value="1">Next 24 hours</option><option value="3">Next 3 days</option><option value="7">This week</option></select></label>
            <label className="field"><span>Sort by</span><select name="sort" defaultValue={sort}><option value="soonest">Free soonest</option><option value="rating">Best rated</option><option value="price">Lowest price</option>{near && <option value="near">Nearest</option>}</select></label>
            <button className="btn">Show</button>
            <div className="filter-row">
              <label className="check"><input type="checkbox" name="women" value="1" defaultChecked={women} /> Female staff</label>
              <label className="check"><input type="checkbox" name="ladies" value="1" defaultChecked={womenOnly} /> Women-only places</label>
              {near && <input type="hidden" name="near" value={get("near")} />}
              <NearMe path={`/${app}/find`} params={kept} on={!!near} />
            </div>
          </form>
        </main>
      </div>
      <section className="wrap" aria-label="Results">
        {list.length ? (
          <>
            <p className="soft">{capped ? `More than ${MAX_MATCHES} matches. Pick an area to narrow it down.` : plural(total, "match", "matches")}{pages > 1 && `, page ${page} of ${pages}`}</p>
            <div className="cards">{list.map((b) => <BizCard key={b.id} b={b} view={only(view, b.currency)} category={category?.key} women={women} />)}</div>
            {pages > 1 && <nav className="row pages" aria-label="Pages">{page > 1 && <Link className="btn btn-quiet" href={to(page - 1)}>Previous</Link>}{page < pages && <Link className="btn" href={to(page + 1)}>Next page</Link>}</nav>}
          </>
        ) : <EmptyNote title="No match yet"><p>Try another area or a wider time.</p><p><Link className="btn" href={`/${app}/find`}>Clear the filters</Link></p></EmptyNote>}
      </section>
    </>
  );
}
