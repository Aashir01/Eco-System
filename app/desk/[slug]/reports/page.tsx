import { DateTime } from "luxon";
import Link from "next/link";
import { requireBusiness } from "@/lib/auth";
import { dueBack, report } from "@/lib/desk";
import { dayShort, money } from "@/lib/format";
import { reportSpan } from "@/lib/span";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/core";

export default async function Reports({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const t = await getT();
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const { biz } = await requireBusiness(slug, "owner");
  const { from, to } = reportSpan(sp, biz.timezone);
  const [r, due] = await Promise.all([report(biz, from, to), dueBack(biz)]);
  const now = DateTime.now().setZone(biz.timezone);
  const iso = (d: DateTime) => d.toISODate()!;
  const at = `/desk/${slug}/reports`;
  const last = now.minus({ months: 1 });
  const quick = [
    [t("This week"), iso(now.startOf("week")), iso(now)], [t("This month"), iso(now.startOf("month")), iso(now)],
    [t("Last month"), iso(last.startOf("month")), iso(last.endOf("month"))], [t("This year"), iso(now.startOf("year")), iso(now)],
  ];
  const cash = (n: number) => money(n, biz.currency);
  const sum = r.total;
  const over = sum.visits + sum.missed;
  const max = Math.max(1, ...r.staff.map((s) => s.income));
  return (
    <section className="report">
      <div className="row">{quick.map(([label, a, b]) => <Link key={label} className="chip" href={`${at}?from=${a}&to=${b}`} aria-current={a === from && b === to ? "true" : undefined}>{label}</Link>)}</div>
      <form className="report-span"><label className="field"><span>{t("From")}</span><input type="date" name="from" defaultValue={from} required /></label><label className="field"><span>{t("To")}</span><input type="date" name="to" defaultValue={to} required /></label><button className="btn btn-quiet">{t("Show")}</button><a className="btn btn-quiet" href={`${at}/export?from=${from}&to=${to}`}>{t("Download for Excel")}</a></form>
      <ul className="stats">
        <li><b>{cash(sum.income)}</b>{plural(t, sum.visits, "from {n} visit", "from {n} visits")}</li>
        <li><b>{sum.missed}</b>{over > 0 ? t("missed, {n}% of visits", { n: Math.round((sum.missed / over) * 100) }) : t("missed")}</li>
        <li><b>{cash(sum.lost)}</b>{t("lost to missed visits")}</li>
        <li><b>{sum.cancelled}</b>{t("cancelled or declined")}</li>
        <li><b>{sum.booked}</b>{t("still to come")}</li>
        <li><b>{sum.online}</b>{t("booked online")}</li>
        {sum.walkins > 0 && <li><b>{sum.walkins}</b>{t("walked in")}</li>}
      </ul>
      <p className="soft">{t("Income is the listed price of each visit, counted on the day it happened. Discounts and tips you took at the till aren't in here.")}</p>
      <h2>{t("By person")}</h2>
      {r.staff.length ? <ul className="bars bars-money">{r.staff.map((s) => <li key={s.name}><span><bdi>{s.name}</bdi><small className="soft">{plural(t, s.visits, "{n} visit", "{n} visits")}{s.missed > 0 && t(", {n} missed", { n: s.missed })}</small></span><span className="bar"><i style={{ width: `${(s.income / max) * 100}%`, background: "var(--accent)" }} /></span><b>{cash(s.income)}</b></li>)}</ul> : <p>{t("Nothing in these dates.")}</p>}
      {r.services.length > 0 && <><h2>{t("By service")}</h2><div className="scroll"><table className="report-table"><thead><tr><th>{t("Service")}</th><th>{t("Visits")}</th><th>{t("Income")}</th></tr></thead><tbody>{r.services.map((s) => <tr key={s.name}><td><bdi>{s.name}</bdi></td><td>{s.visits}</td><td>{cash(s.income)}</td></tr>)}</tbody></table></div></>}
      <h2>{t("Due back")}</h2>
      {due.length ? <><p className="soft">{t("Their usual gap has passed and they have nothing booked.")}</p><ul className="due">{due.map((d, i) => <li key={i}><b><bdi>{d.name}</bdi></b><span><bdi>{d.service}</bdi></span><span className="soft">{t("last came {day}", { day: dayShort(d.last, biz.timezone, t.lang) })}</span></li>)}</ul></>
        : <p>{t("Nobody is overdue. People show up here once a service with a \"due again after\" gap runs past it.")}</p>}
    </section>
  );
}
