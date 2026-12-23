import type { Metadata } from "next";
import Link from "next/link";
import { Header, Theme } from "@/components/shell";
import { Tabs } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { one } from "@/lib/db";
import { waitingCount } from "@/lib/queue";
import { titled, getT } from "@/lib/i18n/server";

export const generateMetadata = titled("Desk", { robots: { index: false } });

export default async function DeskLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz, role } = await requireBusiness(slug);
  const owner = role === "owner";
  const p = await one<{ n: number }>("select count(*)::int as n from bookings where business_id = $1 and status = 'pending' and starts_at > now()", [biz.id]);
  const line = biz.walkins ? await waitingCount(biz) : 0;
  const at = `/desk/${slug}`;
  return (
    <Theme app={biz.app}>
      <Header app={biz.app} />
      <main id="main" className="wrap desk">
        <div className="page-head"><h1><bdi>{biz.name}</bdi></h1><p className="row"><Link href={`/${biz.app}/${slug}`}>{t("See public page")}</Link><Link className="btn" href={`${at}/new`}>{t("Add booking")}</Link></p></div>
        {biz.status === "pending" && <p className="notice">{t("We're checking your details. Set up your services and hours now, and you'll go live as soon as it's approved.")}</p>}
        {biz.status === "suspended" && <p className="notice">{t("This listing is suspended and can't take new bookings online.")}</p>}
        <Tabs label={t("Desk")} items={[{ href: at, label: t("Diary"), badge: p!.n }, { href: `${at}/queue`, label: t("Walk-ins"), badge: line }, { href: `${at}/assistant`, label: t("Assistant"), deep: true },
          ...(owner ? [{ href: `${at}/reports`, label: t("Reports") }, { href: `${at}/services`, label: t("Services") }, { href: `${at}/team`, label: t("Team and hours") }, { href: `${at}/photos`, label: t("Photos") }] : []),
          { href: `${at}/reviews`, label: t("Reviews") }, ...(owner ? [{ href: `${at}/settings`, label: t("Settings") }] : [])]} />
        {children}
      </main>
    </Theme>
  );
}
