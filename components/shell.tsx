import Link from "next/link";
import { APPS, APP_KEYS, cssVars, KILTER, type AppKey } from "@/lib/apps";
import { currentUser } from "@/lib/auth";
import { signout } from "@/app/actions/auth";
import { currencyView } from "@/lib/rates";
import { Level } from "./level";
import { CurrencyPicker } from "./price";
import { getT } from "@/lib/i18n/server";
import { LangPicker } from "./i18n";

export function KilterMark() {
  return <span className="kmark"><Level value={0} size="sm" /><span className="kword"><i>K</i>ilter</span></span>;
}

export async function Theme({ app, children }: { app?: AppKey; children: React.ReactNode }) {
  const t = await getT();
  const cfg = app && APPS[app];
  return (
    <div className="theme" data-app={app ?? "kilter"} data-dark={cfg?.dark || undefined} style={cssVars(cfg ? cfg.colors : KILTER, cfg?.font)}>
      <a className="skip" href="#main">{t("Skip to content")}</a>
      {children}
    </div>
  );
}

export async function Header({ app, field }: { app?: AppKey; field?: boolean }) {
  const t = await getT();
  const [user, view] = await Promise.all([currentUser(), currencyView()]);
  const cfg = app && APPS[app];
  return (
    <header className={`top wrap ${field ? "top-field" : ""}`}>
      <div className="top-brand">
        {cfg ? <><Link href={`/${cfg.key}`} className="wordmark">{cfg.name}</Link><Link href="/" className="by">{t("by Kilter")}</Link></> : <Link href="/" aria-label={t("Kilter home")}><KilterMark /></Link>}
      </div>
      <nav aria-label={t("Main")}>
        {cfg && <Link href={`/${cfg.key}/find`} className="hide-xs">{t("Find a {pro}", { pro: t(cfg.pro) })}</Link>}
        <Link href="/business" className="hide-s">{t("For businesses")}</Link>
        {user ? (
          <>
            <Link href="/account">{t("My bookings")}</Link>
            <form action={signout} className="hide-s"><button className="linkish">{t("Sign out")}</button></form>
          </>
        ) : <Link href="/signin">{t("Sign in")}</Link>}
        <CurrencyPicker value={view.code} />
        <LangPicker />
      </nav>
    </header>
  );
}

export async function Footer({ app }: { app?: AppKey }) {
  const t = await getT();
  const cfg = app && APPS[app];
  const user = await currentUser();
  return (
    <footer className="foot">
      <div className="wrap">
        {cfg?.urgent && <p className="urgent"><b>{t("Is it urgent?")}</b> {t(cfg.urgent)}</p>}
        <div className="foot-grid">
          <div><Link href="/" aria-label={t("Kilter home")}><KilterMark /></Link><p className="soft">{t("One account for everyone who looks after you.")}</p></div>
          <nav aria-label={t("All apps")}>
            {APP_KEYS.map((k) => <Link key={k} href={`/${k}`}><b><bdi>{APPS[k].name}</bdi></b> <span className="soft">{t(APPS[k].trade)}</span></Link>)}
          </nav>
          <nav aria-label={t("Account")}>
            {cfg && <Link href={`/${cfg.key}/find`}>{t("Find a {pro}", { pro: t(cfg.pro) })}</Link>}
            <Link href="/business">{t("List your business")}</Link>
            <Link href="/desk">{t("Business desk")}</Link>
            <Link href="/account">{t("My bookings")}</Link>
            {user?.role === "admin" && <Link href="/admin">{t("Admin")}</Link>}
            {user && <form action={signout}><button className="linkish">{t("Sign out")}</button></form>}
          </nav>
        </div>
      </div>
    </footer>
  );
}
