import Link from "next/link";
import { APPS, APP_KEYS, cssVars, KILTER, type AppKey } from "@/lib/apps";
import { currentUser } from "@/lib/auth";
import { signout } from "@/app/actions/auth";
import { currencyView } from "@/lib/rates";
import { Level } from "./level";
import { CurrencyPicker } from "./price";

export function KilterMark() {
  return <span className="kmark"><Level value={0} size="sm" /><span className="kword"><i>K</i>ilter</span></span>;
}

export function Theme({ app, children }: { app?: AppKey; children: React.ReactNode }) {
  const cfg = app && APPS[app];
  return (
    <div className="theme" data-app={app ?? "kilter"} data-dark={cfg?.dark || undefined} style={cssVars(cfg ? cfg.colors : KILTER, cfg?.font)}>
      <a className="skip" href="#main">Skip to content</a>
      {children}
    </div>
  );
}

export async function Header({ app, field }: { app?: AppKey; field?: boolean }) {
  const [user, view] = await Promise.all([currentUser(), currencyView()]);
  const cfg = app && APPS[app];
  return (
    <header className={`top wrap ${field ? "top-field" : ""}`}>
      <div className="top-brand">
        {cfg ? <><Link href={`/${cfg.key}`} className="wordmark">{cfg.name}</Link><Link href="/" className="by">by Kilter</Link></> : <Link href="/" aria-label="Kilter home"><KilterMark /></Link>}
      </div>
      <nav aria-label="Main">
        {cfg && <Link href={`/${cfg.key}/find`} className="hide-xs">Find a {cfg.pro}</Link>}
        <Link href="/business" className="hide-s">For businesses</Link>
        {user ? (
          <>
            <Link href="/account">My bookings</Link>
            <form action={signout} className="hide-s"><button className="linkish">Sign out</button></form>
          </>
        ) : <Link href="/signin">Sign in</Link>}
        <CurrencyPicker value={view.code} />
      </nav>
    </header>
  );
}

export async function Footer({ app }: { app?: AppKey }) {
  const cfg = app && APPS[app];
  const user = await currentUser();
  return (
    <footer className="foot">
      <div className="wrap">
        {cfg?.urgent && <p className="urgent"><b>Is it urgent?</b> {cfg.urgent}</p>}
        <div className="foot-grid">
          <div><Link href="/" aria-label="Kilter home"><KilterMark /></Link><p className="soft">One account for everyone who looks after you.</p></div>
          <nav aria-label="All apps">
            {APP_KEYS.map((k) => <Link key={k} href={`/${k}`}><b>{APPS[k].name}</b> <span className="soft">{APPS[k].trade}</span></Link>)}
          </nav>
          <nav aria-label="Account">
            {cfg && <Link href={`/${cfg.key}/find`}>Find a {cfg.pro}</Link>}
            <Link href="/business">List your business</Link>
            <Link href="/desk">Business desk</Link>
            <Link href="/account">My bookings</Link>
            {user?.role === "admin" && <Link href="/admin">Admin</Link>}
            {user && <form action={signout}><button className="linkish">Sign out</button></form>}
          </nav>
        </div>
      </div>
    </footer>
  );
}
