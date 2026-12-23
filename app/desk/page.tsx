import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyNote } from "@/components/cards";
import { Footer, Header, Theme } from "@/components/shell";
import { APPS } from "@/lib/apps";
import { requireUser } from "@/lib/auth";
import { businessesOf } from "@/lib/data";

export const metadata: Metadata = { title: "Business desk" };

export default async function DeskIndex() {
  const user = await requireUser("/desk");
  const list = await businessesOf(user.id);
  if (list.length === 1) redirect(`/desk/${list[0].slug}`);
  return (
    <Theme><Header /><main id="main" className="wrap narrow">
      {list.length ? <><h1>Which desk?</h1><ul className="pick-list">{list.map((b) => <li key={b.id}><Link href={`/desk/${b.slug}`}><b>{b.name}</b><span className="soft">{APPS[b.app].name}, {b.city}</span></Link></li>)}</ul></>
        : <EmptyNote title="No business here yet"><p>List yours and you'll get a diary, bookings and reviews.</p></EmptyNote>}
      <p><Link className="btn" href="/business/new">Add a business</Link></p>
    </main><Footer /></Theme>
  );
}
