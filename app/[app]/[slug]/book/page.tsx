import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { book } from "@/app/actions/booking";
import { BookingFlow } from "@/components/booking-flow";
import { EmptyNote } from "@/components/cards";
import { Header } from "@/components/shell";
import { APPS, isApp } from "@/lib/apps";
import { currentUser } from "@/lib/auth";
import { only } from "@/lib/currency";
import { profile } from "@/lib/data";
import { flowServices } from "@/lib/flow";
import { currencyView } from "@/lib/rates";
import { titled, getT } from "@/lib/i18n/server";

export const generateMetadata = titled("Book", { robots: { index: false } });

export default async function Book({ params, searchParams }: { params: Promise<{ app: string; slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const t = await getT();
  const { app, slug } = await params;
  if (!isApp(app)) notFound();
  const [p, user, sp, view] = await Promise.all([profile(app, slug), currentUser(), searchParams, currencyView()]);
  if (!p || p.biz.status !== "live") notFound();
  const services = await flowServices(p.biz.id, p.services);
  const at = Number(sp.at);
  return (
    <>
      <Header app={app} />
      <main id="main" className="wrap">
        <p><Link href={`/${app}/${slug}`}>{t("Back to {name}", { name: p.biz.name })}</Link></p>
        <h1 className="sr">{t("Book at {name}", { name: p.biz.name })}</h1>
        {services.length ? (
          <BookingFlow app={app} view={only(view, p.biz.currency)} biz={{ slug, name: p.biz.name, timezone: p.biz.timezone, city: p.biz.city, currency: p.biz.currency, auto_confirm: p.biz.auto_confirm, cancel_hours: p.biz.cancel_hours }}
            services={services} staff={p.staff.map(({ id, name, title, gender }) => ({ id, name, title, gender }))} noteLabel={t(APPS[app].noteLabel)} action={book}
            start={{ service: sp.service, staff: sp.staff, category: sp.category, at: at > Date.now() ? at : undefined }} me={user && { name: user.name, phone: user.phone }} />
        ) : <EmptyNote title={t("Nothing to book online yet")}><p>{t("Call them on {phone}.", { phone: p.biz.phone })}</p></EmptyNote>}
      </main>
    </>
  );
}
