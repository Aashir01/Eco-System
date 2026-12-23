import Link from "next/link";
import { Level } from "@/components/level";
import { APPS, APP_KEYS } from "@/lib/apps";
import { getT } from "@/lib/i18n/server";

const TILT = [-0.9, 0.7, -0.5, 0.9, -0.8, 0.5, -0.9, 0.7];

export default async function Home() {
  const t = await getT();
  return (
    <>
      <section className="hub-hero wrap">
        <h1>{t("Get everything back in kilter")}</h1>
        <div>
          <p>{t("Teeth, hair, knees, head, dog. Eight booking apps with real times you can take now, and one account that works in all of them.")}</p>
          <Level value={0} size="lg" />
        </div>
      </section>
      <nav className="stack" aria-label={t("The apps")}>
        {APP_KEYS.map((k, i) => {
          const a = APPS[k];
          return (
            <Link key={k} href={`/${k}`} className="plank" data-app={k} style={{ "--tilt": `${TILT[i]}deg`, "--i": i, "--display": a.font, background: a.colors.field, color: a.colors.onField } as React.CSSProperties}>
              <span className="plank-name">{a.name}</span>
              <span className="plank-trade">{t(a.trade)}</span>
            </Link>
          );
        })}
      </nav>
      <section className="wrap split-band">
        <div>
          <h2>{t("A level for each part of your life")}</h2>
          <p>{t("After a visit, Kilter remembers how often you meant to go back. The bubble drifts as time passes. When it reaches the edge, you're due.")}</p>
          <p><Link className="btn" href="/account">{t("See your levels")}</Link></p>
        </div>
        <ul className="demo-levels" aria-label={t("Example levels")}>
          {([[t("Barber"), 0.05, t("Went last week")], [t("Dentist"), 0.55, t("Due in two months")], [t("Dog's boosters"), 0.95, t("Three weeks late")]] as const).map(([l, v, said]) => (
            <li key={l}><b>{l}</b><Level value={v} size="lg" /><span className="soft">{said}</span></li>
          ))}
        </ul>
      </section>
      <section className="pro-band">
        <div className="wrap">
          <h2>{t("Run a practice, a salon or a chair?")}</h2>
          <p>{t("Take bookings day and night, keep one diary for the whole team, and never double-book. Free for one person.")}</p>
          <p><Link className="btn" href="/business">{t("List your business")}</Link></p>
        </div>
      </section>
    </>
  );
}
