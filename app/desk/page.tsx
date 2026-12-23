import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyNote } from "@/components/cards";
import { Footer, Header, Theme } from "@/components/shell";
import { APPS } from "@/lib/apps";
import { requireUser } from "@/lib/auth";
import { businessesOf } from "@/lib/data";
import { titled, getT } from "@/lib/i18n/server";

export const generateMetadata = titled("Business desk");

export default async function DeskIndex() {
  const t = await getT();
  const user = await requireUser("/desk");
  const list = await businessesOf(user.id);
  if (list.length === 1) redirect(`/desk/${list[0].slug}`);
  return (
    <Theme><Header /><main id="main" className="wrap narrow">
      {list.length ? <><h1>{t("Which desk?")}</h1><ul className="pick-list">{list.map((b) => <li key={b.id}><Link href={`/desk/${b.slug}`}><b><bdi>{b.name}</bdi></b><span className="soft"><bdi>{APPS[b.app].name}</bdi>{t(", ")}<bdi>{b.city}</bdi></span></Link></li>)}</ul></>
        : <EmptyNote title={t("No business here yet")}><p>{t("List yours and you'll get a diary, bookings and reviews.")}</p></EmptyNote>}
      <p><Link className="btn" href="/business/new">{t("Add a business")}</Link></p>
    </main><Footer /></Theme>
  );
}
