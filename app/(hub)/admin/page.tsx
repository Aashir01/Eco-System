import type { Metadata } from "next";
import Link from "next/link";
import { setListing, setPlan } from "@/app/actions/admin";
import { confirmPayment, refusePayment } from "@/app/actions/plan";
import { ActButton, ActionForm } from "@/components/ui";
import { APPS, APP_KEYS, PLANS } from "@/lib/apps";
import { cost, type Tokens } from "@/lib/assistant/model";
import { requireAdmin } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { dayShort, money } from "@/lib/format";
import { waitingPayments } from "@/lib/plans";
import type { Business } from "@/lib/types";
import { titled, getT } from "@/lib/i18n/server";
import { mark, plural } from "@/lib/i18n/core";

export const generateMetadata = titled("Admin");
const LISTING = { live: mark("Live"), pending: mark("Waiting"), suspended: mark("Suspended") };

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const t = await getT();
  await requireAdmin();
  const text = (await searchParams).q?.trim() ?? "";
  const [stats, perApp, list, payments, mailbox, flagged, ai] = await Promise.all([
    one<{ live: number; waiting: number; members: number; week: number }>(
      `select (select count(*) from businesses where status = 'live')::int as live, (select count(*) from businesses where status = 'pending')::int as waiting,
         (select count(*) from users)::int as members, (select count(*) from bookings where created_at > now() - interval '7 days')::int as week`),
    q<{ app: string; n: number }>("select app, count(*)::int as n from businesses where status = 'live' group by app"),
    q<Business & { email: string }>(
      `select b.*, u.email from businesses b join users u on u.id = b.owner_id
       where $1 = '' or b.name ilike '%' || $1 || '%' or b.city ilike '%' || $1 || '%' or u.email ilike '%' || $1 || '%'
       order by (b.status = 'pending') desc, b.created_at desc, b.name limit 100`, [text.replace(/[\\%_]/g, "\\$&")]),
    waitingPayments(),
    one<{ n: number }>("select count(*)::int as n from outbox where sent_at is null"),
    one<{ n: number }>("select count(*)::int as n from reviews where reported is not null"),
    one<Tokens & { n: number }>("select coalesce(sum(questions), 0)::int as n, coalesce(sum(input_tokens), 0)::float8 as input_tokens, coalesce(sum(cache_read_tokens), 0)::float8 as cache_read_tokens, coalesce(sum(cache_write_tokens), 0)::float8 as cache_write_tokens, coalesce(sum(output_tokens), 0)::float8 as output_tokens from assistant_usage where month = date_trunc('month', now())::date"),
  ]);
  const max = Math.max(1, ...perApp.map((p) => p.n));
  return (
    <div className="wrap">
      <div className="page-head"><h1>{t("Admin")}</h1><Link href="/admin/reviews">{t("Reviews")}{flagged!.n > 0 && ` (${t("{n} reported", { n: flagged!.n })})`}</Link></div>
      <ul className="stats">
        <li><b>{stats!.live}</b>{t("live listings")}</li><li><b>{stats!.waiting}</b>{t("waiting for approval")}</li><li><b>{stats!.members}</b>{t("accounts")}</li><li><b>{stats!.week}</b>{t("bookings made this week")}</li><li><b>{mailbox!.n}</b>{t("emails not sent")}</li><li><b>{ai!.n}</b>{t("assistant questions this month, about {cost}", { cost: `$${cost(ai!).toFixed(2)}` })}</li>
      </ul>
      <section><h2>{t("Listings per app")}</h2><ul className="bars">{APP_KEYS.map((k) => { const n = perApp.find((p) => p.app === k)?.n ?? 0; return <li key={k}><span><bdi>{APPS[k].name}</bdi></span><span className="bar"><i style={{ width: `${(n / max) * 100}%`, background: APPS[k].colors.field }} /></span><b>{n}</b></li>; })}</ul></section>
      <section id="payments">
        <h2>{t("Plan payments to check")}</h2>
        {payments.length === 0 ? <p className="soft">{t("Nothing to check.")}</p> : <>
          <p>{t("Find each one in your Easypaisa history. Confirm only if the transaction ID and the amount both match.")}</p>
          <ul className="reviews">{payments.map((p) => (
            <li key={p.id}>
              <p><Link href={`/desk/${p.slug}`}><bdi>{p.name}</bdi></Link>{t(", ")}{t(PLANS[p.plan].name)}{t(", ")}{plural(t, p.months, "{n} month", "{n} months")}{t(", ")}<b>{money(p.amount_cents, p.currency)}</b></p>
              <p>{t("Transaction ID")} <b className="wallet"><bdi>{p.reference}</bdi></b>{t(", ")}{t("from {phone} on {day}", { phone: p.sender, day: dayShort(p.created_at, "Asia/Karachi", t.lang) })}</p>
              <ActButton act={confirmPayment.bind(null, p.id)} label={t("The money is there")} tone="btn" sure={t("Start their plan?")} />
              <details><summary className="linkish">{t("I can't find it")}</summary><ActionForm action={refusePayment.bind(null, p.id)} submit={t("Tell them")} tone="btn btn-quiet"><label className="field"><span>{t("What should they check?")}</span><input name="why" required maxLength={200} /></label></ActionForm></details>
            </li>))}</ul>
        </>}
      </section>
      <section>
        <div className="page-head"><h2>{t("Businesses")}</h2><form className="mini-search"><input name="q" defaultValue={text} placeholder={t("Name, city or owner email")} aria-label={t("Search businesses")} /><button className="btn btn-quiet">{t("Search")}</button></form></div>
        <div className="scroll"><table>
          <thead><tr><th>{t("Business")}</th><th>{t("App")}</th><th>{t("Owner")}</th><th>{t("Licence")}</th><th>{t("Plan")}</th><th>{t("Status")}</th><th /></tr></thead>
          <tbody>
            {list.map((b) => (
              <tr key={b.id}>
                <td><Link href={`/desk/${b.slug}`}><bdi>{b.name}</bdi></Link><small>{t("{city}, joined {day}", { city: b.city, day: dayShort(b.created_at, "utc", t.lang) })}</small></td>
                <td><bdi>{APPS[b.app].name}</bdi></td><td>{b.email}</td><td>{b.licence || t("Not needed")}</td>
                <td><form action={setPlan.bind(null, b.id)} className="mini"><select name="plan" defaultValue={b.plan} aria-label={t("Plan for {name}", { name: b.name })}>{Object.entries(PLANS).map(([k, p]) => <option key={k} value={k}>{t(p.name)}</option>)}</select><button className="linkish">{t("Set")}</button></form>{b.plan_until && <small>{+b.plan_until > Date.now() ? t("until {day}", { day: dayShort(b.plan_until, "Asia/Karachi", t.lang) }) : t("ended {day}", { day: dayShort(b.plan_until, "Asia/Karachi", t.lang) })}</small>}</td>
                <td><span className={`pill pill-${b.status}`}>{t(LISTING[b.status])}</span></td>
                <td>{b.status !== "live" ? <form action={setListing.bind(null, b.id, "live")}><button className="btn">{b.status === "pending" ? t("Approve") : t("Restore")}</button></form> : <form action={setListing.bind(null, b.id, "suspended")}><button className="btn btn-quiet">{t("Suspend")}</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}
