import type { Metadata } from "next";
import Link from "next/link";
import { openBusiness } from "@/app/actions/desk";
import { ActionForm, ZoneSelect } from "@/components/ui";
import { APPS, APP_KEYS, isApp } from "@/lib/apps";
import { CURRENCIES, CURRENCY_GROUPS, HOME } from "@/lib/currency";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "List your business" };

export default async function New({ searchParams }: { searchParams: Promise<{ app?: string }> }) {
  const { app } = await searchParams;
  const user = await requireUser(`/business/new${isApp(app) ? `?app=${app}` : ""}`);
  if (!isApp(app)) {
    return (
      <div className="wrap narrow">
        <h1>What do you do?</h1>
        <ul className="pick-list">{APP_KEYS.map((k) => <li key={k}><Link href={`/business/new?app=${k}`}><b>{APPS[k].trade}</b><span className="soft">You'll be on {APPS[k].name}</span></Link></li>)}</ul>
      </div>
    );
  }
  const a = APPS[app];
  return (
    <div className="wrap narrow">
      <h1>Join {a.name}</h1>
      <p>Five minutes. We check every new listing{a.licence ? " and its licence number" : ""} before it goes live. <Link href="/business/new">Not {a.trade.toLowerCase()}?</Link></p>
      <ActionForm action={openBusiness} submit="Open my desk">
        <input type="hidden" name="app" value={app} />
        <h2>Your {a.place}</h2>
        <label className="field"><span>Name</span><input name="name" required maxLength={80} /></label>
        <label className="field"><span>What you're known for, in one line (optional)</span><input name="tagline" maxLength={90} /></label>
        <label className="field"><span>Street address</span><input name="address" required maxLength={160} autoComplete="street-address" /></label>
        <label className="field"><span>Area, such as Gulberg or Clifton (optional)</span><input name="area" maxLength={60} /></label>
        <div className="pair"><label className="field"><span>City</span><input name="city" required maxLength={60} /></label><label className="field"><span>Country</span><input name="country" defaultValue={HOME.country} required maxLength={60} autoComplete="country-name" /></label></div>
        <div className="pair">
          <label className="field"><span>Time zone</span><ZoneSelect zones={Intl.supportedValuesOf("timeZone")} /></label>
          <label className="field"><span>Currency you charge in</span><select name="currency" defaultValue={HOME.currency} required>{CURRENCY_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.items.map(([c, n]) => <option key={c} value={c}>{c} {n}</option>)}</optgroup>)}<optgroup label="Everywhere else">{Intl.supportedValuesOf("currency").filter((c) => !CURRENCIES.includes(c)).map((c) => <option key={c}>{c}</option>)}</optgroup></select></label>
        </div>
        <label className="field"><span>Phone</span><input name="phone" type="tel" required maxLength={40} /></label>
        {a.licence && <label className="field"><span>{a.licence}</span><input name="licence" required maxLength={60} /></label>}
        <h2>First calendar</h2>
        <div className="pair"><label className="field"><span>Your name</span><input name="person" defaultValue={user.name} required maxLength={80} /></label><label className="field"><span>Job title (optional)</span><input name="title" maxLength={60} /></label></div>
        <h2>First service</h2>
        <div className="pair">
          <label className="field"><span>Name</span><input name="service" required maxLength={80} /></label>
          <label className="field"><span>Kind</span><select name="category">{a.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
        </div>
        <div className="pair"><label className="field"><span>Minutes</span><input name="minutes" type="number" min={5} max={600} defaultValue={45} required /></label><label className="field"><span>Price</span><input name="price" inputMode="decimal" required /></label></div>
        <p className="soft">You'll start with Monday to Friday, 9 to 5. Change hours, add services and invite the team from your desk.</p>
      </ActionForm>
    </div>
  );
}
