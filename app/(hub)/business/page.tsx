import type { Metadata } from "next";
import Link from "next/link";
import { Price } from "@/components/price";
import { APP_KEYS, localApp, PLANS } from "@/lib/apps";
import { only } from "@/lib/currency";
import { currencyView } from "@/lib/rates";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("For businesses"), description: t("Bookings, one diary for the team and no double bookings. Free for one person.") };
}

export default async function Business() {
  const t = await getT();
  const view = only(await currencyView(), "USD");
  return (
    <>
      <section className="wrap biz-hero">
        <h1>{t("Your diary, filled by people who already know what they want")}</h1>
        <div><p>{t("Customers find you on the app for your trade, mark what they need, and take a real gap in your calendar. You get the details before they walk in.")}</p><p><Link className="btn" href="/business/new">{t("List your business")}</Link></p></div>
      </section>
      <section className="wrap">
        <h2>{t("Which app is yours?")}</h2>
        <ul className="trades">
          {APP_KEYS.map((k) => {
            const a = localApp(k, t);
            return (
              <li key={k} data-app={k} style={{ background: a.colors.field, color: a.colors.onField, "--display": a.font } as React.CSSProperties}>
                <Link href={`/business/new?app=${k}`}><span className="levels-name">{a.name}</span><b>{a.trade}</b><span>{a.forPros}</span></Link>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="wrap facts">
        <div><h2>{t("No double bookings")}</h2><p>{t("The database itself refuses two bookings for one person at one time, even when ten people press the button together.")}</p></div>
        <div><h2>{t("Your rules")}</h2><p>{t("Accept bookings yourself or let them through. Set the shortest notice, how late people can cancel, clean-up time and split shifts.")}</p></div>
        <div><h2>{t("Phone bookings too")}</h2><p>{t("Add a call or a walk-in from the desk in a few taps. It blocks the same diary the app reads.")}</p></div>
      </section>
      <section className="wrap" id="plans">
        <h2>{t("Plans")}</h2>
        <ul className="plans">
          {Object.values(PLANS).map((p) => <li key={p.name}><h3>{t(p.name)}</h3><p className="price"><Price cents={(view.code === "PKR" ? p.prices.PKR : p.prices.USD) * 100} currency={view.code === "PKR" ? "PKR" : "USD"} view={view} />{p.prices.USD > 0 && <small> {t("a month")}</small>}</p><p>{t(p.blurb)}</p><p>{t("{n} assistant questions a month", { n: p.asks })}</p></li>)}
        </ul>
        <p>{t("Every plan has unlimited bookings, reviews and reminders. Start on Solo and move up when you hire.")}</p>
      </section>
    </>
  );
}
