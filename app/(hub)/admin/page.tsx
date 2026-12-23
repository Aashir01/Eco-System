import type { Metadata } from "next";
import Link from "next/link";
import { setListing, setPlan } from "@/app/actions/admin";
import { APPS, APP_KEYS, PLANS } from "@/lib/apps";
import { cost, type Tokens } from "@/lib/assistant/model";
import { requireAdmin } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { dayShort } from "@/lib/format";
import type { Business } from "@/lib/types";

export const metadata: Metadata = { title: "Admin" };

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const text = (await searchParams).q?.trim() ?? "";
  const [stats, perApp, list, mailbox, flagged, ai] = await Promise.all([
    one<{ live: number; waiting: number; members: number; week: number }>(
      `select (select count(*) from businesses where status = 'live')::int as live, (select count(*) from businesses where status = 'pending')::int as waiting,
         (select count(*) from users)::int as members, (select count(*) from bookings where created_at > now() - interval '7 days')::int as week`),
    q<{ app: string; n: number }>("select app, count(*)::int as n from businesses where status = 'live' group by app"),
    q<Business & { email: string }>(
      `select b.*, u.email from businesses b join users u on u.id = b.owner_id
       where $1 = '' or b.name ilike '%' || $1 || '%' or b.city ilike '%' || $1 || '%' or u.email ilike '%' || $1 || '%'
       order by (b.status = 'pending') desc, b.created_at desc, b.name limit 100`, [text.replace(/[\\%_]/g, "\\$&")]),
    one<{ n: number }>("select count(*)::int as n from outbox where sent_at is null"),
    one<{ n: number }>("select count(*)::int as n from reviews where reported is not null"),
    one<Tokens & { n: number }>("select coalesce(sum(questions), 0)::int as n, coalesce(sum(input_tokens), 0)::float8 as input_tokens, coalesce(sum(cache_read_tokens), 0)::float8 as cache_read_tokens, coalesce(sum(cache_write_tokens), 0)::float8 as cache_write_tokens, coalesce(sum(output_tokens), 0)::float8 as output_tokens from assistant_usage where month = date_trunc('month', now())::date"),
  ]);
  const max = Math.max(1, ...perApp.map((p) => p.n));
  return (
    <div className="wrap">
      <div className="page-head"><h1>Admin</h1><Link href="/admin/reviews">Reviews{flagged!.n > 0 && ` (${flagged!.n} reported)`}</Link></div>
      <ul className="stats">
        <li><b>{stats!.live}</b>live listings</li><li><b>{stats!.waiting}</b>waiting for approval</li><li><b>{stats!.members}</b>accounts</li><li><b>{stats!.week}</b>bookings made this week</li><li><b>{mailbox!.n}</b>emails not sent</li><li><b>{ai!.n}</b>assistant questions this month, about ${cost(ai!).toFixed(2)}</li>
      </ul>
      <section><h2>Listings per app</h2><ul className="bars">{APP_KEYS.map((k) => { const n = perApp.find((p) => p.app === k)?.n ?? 0; return <li key={k}><span>{APPS[k].name}</span><span className="bar"><i style={{ width: `${(n / max) * 100}%`, background: APPS[k].colors.field }} /></span><b>{n}</b></li>; })}</ul></section>
      <section>
        <div className="page-head"><h2>Businesses</h2><form className="mini-search"><input name="q" defaultValue={text} placeholder="Name, city or owner email" aria-label="Search businesses" /><button className="btn btn-quiet">Search</button></form></div>
        <div className="scroll"><table>
          <thead><tr><th>Business</th><th>App</th><th>Owner</th><th>Licence</th><th>Plan</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((b) => (
              <tr key={b.id}>
                <td><Link href={`/desk/${b.slug}`}>{b.name}</Link><small>{b.city}, joined {dayShort(b.created_at, "utc")}</small></td>
                <td>{APPS[b.app].name}</td><td>{b.email}</td><td>{b.licence || "Not needed"}</td>
                <td><form action={setPlan.bind(null, b.id)} className="mini"><select name="plan" defaultValue={b.plan} aria-label={`Plan for ${b.name}`}>{Object.entries(PLANS).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}</select><button className="linkish">Set</button></form></td>
                <td><span className={`pill pill-${b.status}`}>{b.status}</span></td>
                <td>{b.status !== "live" ? <form action={setListing.bind(null, b.id, "live")}><button className="btn">{b.status === "pending" ? "Approve" : "Restore"}</button></form> : <form action={setListing.bind(null, b.id, "suspended")}><button className="btn btn-quiet">Suspend</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}
