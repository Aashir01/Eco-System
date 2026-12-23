import Link from "next/link";
import { Level } from "@/components/level";
import { APPS, APP_KEYS } from "@/lib/apps";

const TILT = [-0.9, 0.7, -0.5, 0.9, -0.8, 0.5, -0.9, 0.7];

export default function Home() {
  return (
    <>
      <section className="hub-hero wrap">
        <h1>Get everything back in kilter</h1>
        <div>
          <p>Teeth, hair, knees, head, dog. Eight booking apps with real times you can take now, and one account that works in all of them.</p>
          <Level value={0} size="lg" />
        </div>
      </section>
      <nav className="stack" aria-label="The apps">
        {APP_KEYS.map((k, i) => {
          const a = APPS[k];
          return (
            <Link key={k} href={`/${k}`} className="plank" data-app={k} style={{ "--tilt": `${TILT[i]}deg`, "--i": i, "--display": a.font, background: a.colors.field, color: a.colors.onField } as React.CSSProperties}>
              <span className="plank-name">{a.name}</span>
              <span className="plank-trade">{a.trade}</span>
            </Link>
          );
        })}
      </nav>
      <section className="wrap split-band">
        <div>
          <h2>A level for each part of your life</h2>
          <p>After a visit, Kilter remembers how often you meant to go back. The bubble drifts as time passes. When it reaches the edge, you're due.</p>
          <p><Link className="btn" href="/account">See your levels</Link></p>
        </div>
        <ul className="demo-levels" aria-label="Example levels">
          {([["Barber", 0.05, "Went last week"], ["Dentist", 0.55, "Due in two months"], ["Dog's boosters", 0.95, "Three weeks late"]] as const).map(([l, v, t]) => (
            <li key={l}><b>{l}</b><Level value={v} size="lg" /><span className="soft">{t}</span></li>
          ))}
        </ul>
      </section>
      <section className="pro-band">
        <div className="wrap">
          <h2>Run a practice, a salon or a chair?</h2>
          <p>Take bookings day and night, keep one diary for the whole team, and never double-book. Free for one person.</p>
          <p><Link className="btn" href="/business">List your business</Link></p>
        </div>
      </section>
    </>
  );
}
