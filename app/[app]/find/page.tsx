import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BizCard, EmptyNote } from "@/components/cards";
import { NearMe } from "@/components/near-me";
import { Header } from "@/components/shell";
import { APPS, isApp, localApp } from "@/lib/apps";
import { only } from "@/lib/currency";
import { MAX_MATCHES, PAGE, places, search, SORTS } from "@/lib/data";
import { currencyView } from "@/lib/rates";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/core";

type P = { params: Promise<{ app: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { app } = await params;
    const t = await getT();
  return isApp(app) ? { title: t("Find a {pro}", { pro: t(APPS[app].pro) }) } : {};
}

export default async function Find({ params, searchParams }: P) {
  const t = await getT();
  const { app } = await params;
  if (!isApp(app)) notFound();
  const a = localApp(app, t);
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
          <h1>{category ? category.label : t("Find a {pro}", { pro: a.pro })}</h1>
          <form className="filters">
            <label className="field grow"><span>{t("Name, service or street")}</span><input name="q" type="search" defaultValue={get("q")} maxLength={80} /></label>
            <label className="field"><span>{t("For")}</span><select name="category" defaultValue={category?.key ?? ""}><option value="">{t("Anything")}</option>{a.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
            <label className="field"><span>{t("Where")}</span><select name="city" defaultValue={get("city") ?? ""}><option value="">{t("Anywhere")}</option>{towns.map(({ city, areas }) => <optgroup key={city} label={city}><option value={city}>{t("All of {city}", { city })}</option>{areas.map((x) => <option key={x} value={`${city}|${x}`}>{x}</option>)}</optgroup>)}</select></label>
            <label className="field"><span>{t("When")}</span><select name="within" defaultValue={get("within") ?? ""}><option value="">{t("Any time")}</option><option value="1">{t("Next 24 hours")}</option><option value="3">{t("Next 3 days")}</option><option value="7">{t("This week")}</option></select></label>
            <label className="field"><span>{t("Sort by")}</span><select name="sort" defaultValue={sort}><option value="soonest">{t("Free soonest")}</option><option value="rating">{t("Best rated")}</option><option value="price">{t("Lowest price")}</option>{near && <option value="near">{t("Nearest")}</option>}</select></label>
            <button className="btn">{t("Show")}</button>
            <div className="filter-row">
              <label className="check"><input type="checkbox" name="women" value="1" defaultChecked={women} /> {t("Female staff")}</label>
              <label className="check"><input type="checkbox" name="ladies" value="1" defaultChecked={womenOnly} /> {t("Women-only places")}</label>
              {near && <input type="hidden" name="near" value={get("near")} />}
              <NearMe path={`/${app}/find`} params={kept} on={!!near} />
            </div>
          </form>
        </main>
      </div>
      <section className="wrap" aria-label={t("Results")}>
        {list.length ? (
          <>
            <p className="soft">{capped ? t("More than {n} matches. Pick an area to narrow it down.", { n: MAX_MATCHES }) : plural(t, total, "{n} match", "{n} matches")}{pages > 1 && `${t(", ")}${t("page {page} of {pages}", { page, pages })}`}</p>
            <div className="cards">{list.map((b) => <BizCard key={b.id} b={b} view={only(view, b.currency)} category={category?.key} women={women} />)}</div>
            {pages > 1 && <nav className="row pages" aria-label={t("Pages")}>{page > 1 && <Link className="btn btn-quiet" href={to(page - 1)}>{t("Previous")}</Link>}{page < pages && <Link className="btn" href={to(page + 1)}>{t("Next page")}</Link>}</nav>}
          </>
        ) : <EmptyNote title={t("No match yet")}><p>{t("Try another area or a wider time.")}</p><p><Link className="btn" href={`/${app}/find`}>{t("Clear the filters")}</Link></p></EmptyNote>}
      </section>
    </>
  );
}
