import { DateTime } from "luxon";
import Link from "next/link";
import { requireBusiness } from "@/lib/auth";
import { dueBack, report } from "@/lib/desk";
import { dayShort, money, plural } from "@/lib/format";
import { reportSpan } from "@/lib/span";

export default async function Reports({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const { biz } = await requireBusiness(slug, "owner");
  const { from, to } = reportSpan(sp, biz.timezone);
  const [r, due] = await Promise.all([report(biz, from, to), dueBack(biz)]);
  const now = DateTime.now().setZone(biz.timezone);
  const iso = (d: DateTime) => d.toISODate()!;
  const at = `/desk/${slug}/reports`;
  const last = now.minus({ months: 1 });
  const quick = [
    ["This week", iso(now.startOf("week")), iso(now)], ["This month", iso(now.startOf("month")), iso(now)],
    ["Last month", iso(last.startOf("month")), iso(last.endOf("month"))], ["This year", iso(now.startOf("year")), iso(now)],
  ];
  const cash = (n: number) => money(n, biz.currency);
  const t = r.total;
  const over = t.visits + t.missed;
  const max = Math.max(1, ...r.staff.map((s) => s.income));
  return (
    <section className="report">
      <div className="row">{quick.map(([label, a, b]) => <Link key={label} className="chip" href={`${at}?from=${a}&to=${b}`} aria-current={a === from && b === to ? "true" : undefined}>{label}</Link>)}</div>
      <form className="report-span"><label className="field"><span>From</span><input type="date" name="from" defaultValue={from} required /></label><label className="field"><span>To</span><input type="date" name="to" defaultValue={to} required /></label><button className="btn btn-quiet">Show</button><a className="btn btn-quiet" href={`${at}/export?from=${from}&to=${to}`}>Download for Excel</a></form>
      <ul className="stats">
        <li><b>{cash(t.income)}</b>from {plural(t.visits, "visit")}</li>
        <li><b>{t.missed}</b>missed{over > 0 && `, ${Math.round((t.missed / over) * 100)}% of visits`}</li>
        <li><b>{cash(t.lost)}</b>lost to missed visits</li>
        <li><b>{t.cancelled}</b>cancelled or declined</li>
        <li><b>{t.booked}</b>still to come</li>
        <li><b>{t.online}</b>booked online</li>
      </ul>
      <p className="soft">Income is the listed price of each visit, counted on the day it happened. Discounts and tips you took at the till aren't in here.</p>
      <h2>By person</h2>
      {r.staff.length ? <ul className="bars bars-money">{r.staff.map((s) => <li key={s.name}><span>{s.name}<small className="soft">{plural(s.visits, "visit")}{s.missed > 0 && `, ${s.missed} missed`}</small></span><span className="bar"><i style={{ width: `${(s.income / max) * 100}%`, background: "var(--accent)" }} /></span><b>{cash(s.income)}</b></li>)}</ul> : <p>Nothing in these dates.</p>}
      {r.services.length > 0 && <><h2>By service</h2><div className="scroll"><table className="report-table"><thead><tr><th>Service</th><th>Visits</th><th>Income</th></tr></thead><tbody>{r.services.map((s) => <tr key={s.name}><td>{s.name}</td><td>{s.visits}</td><td>{cash(s.income)}</td></tr>)}</tbody></table></div></>}
      <h2>Due back</h2>
      {due.length ? <><p className="soft">Their usual gap has passed and they have nothing booked.</p><ul className="due">{due.map((d, i) => <li key={i}><b>{d.name}</b><span>{d.service}</span><span className="soft">last came {dayShort(d.last, biz.timezone)}</span></li>)}</ul></>
        : <p>Nobody is overdue. People show up here once a service with a "due again after" gap runs past it.</p>}
    </section>
  );
}
