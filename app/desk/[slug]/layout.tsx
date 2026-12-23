import type { Metadata } from "next";
import Link from "next/link";
import { Header, Theme } from "@/components/shell";
import { Tabs } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { one } from "@/lib/db";

export const metadata: Metadata = { title: "Desk", robots: { index: false } };

export default async function DeskLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { biz, role } = await requireBusiness(slug);
  const owner = role === "owner";
  const p = await one<{ n: number }>("select count(*)::int as n from bookings where business_id = $1 and status = 'pending' and starts_at > now()", [biz.id]);
  const at = `/desk/${slug}`;
  return (
    <Theme app={biz.app}>
      <Header app={biz.app} />
      <main id="main" className="wrap desk">
        <div className="page-head"><h1>{biz.name}</h1><p className="row"><Link href={`/${biz.app}/${slug}`}>See public page</Link><Link className="btn" href={`${at}/new`}>Add booking</Link></p></div>
        {biz.status === "pending" && <p className="notice">We're checking your details. Set up your services and hours now, and you'll go live as soon as it's approved.</p>}
        {biz.status === "suspended" && <p className="notice">This listing is suspended and can't take new bookings online.</p>}
        <Tabs label="Desk" items={[{ href: at, label: "Diary", badge: p!.n }, { href: `${at}/assistant`, label: "Assistant", deep: true },
          ...(owner ? [{ href: `${at}/reports`, label: "Reports" }, { href: `${at}/services`, label: "Services" }, { href: `${at}/team`, label: "Team and hours" }, { href: `${at}/photos`, label: "Photos" }] : []),
          { href: `${at}/reviews`, label: "Reviews" }, ...(owner ? [{ href: `${at}/settings`, label: "Settings" }] : [])]} />
        {children}
      </main>
    </Theme>
  );
}
