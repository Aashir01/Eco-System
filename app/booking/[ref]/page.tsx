import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancel, move, review } from "@/app/actions/booking";
import { Level } from "@/components/level";
import { MoveBooking } from "@/components/move";
import { Charge } from "@/components/price";
import { Footer, Header, Theme } from "@/components/shell";
import { ActButton, ActionForm, RatingInput } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { canChange, canReview, changeDeadline } from "@/lib/booking";
import { bookingByRef } from "@/lib/data";
import { dayLong, dayShort, time, whereIs } from "@/lib/format";
import { only } from "@/lib/currency";
import { currencyView } from "@/lib/rates";
import { titled, getT } from "@/lib/i18n/server";
import { Phone } from "@/components/rich";

export const generateMetadata = titled("Your booking", { robots: { index: false } });

export default async function BookingPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ new?: string; moved?: string }> }) {
  const t = await getT();
  const { ref } = await params;
  const user = await requireUser(`/booking/${ref}`);
  const [b, sp, view] = await Promise.all([bookingByRef(ref), searchParams, currencyView()]);
  if (!b || b.customer_id !== user.id) notFound();
  const live = b.status === "pending" || b.status === "confirmed";
  const ahead = live && +b.starts_at > Date.now();
  const title =
    b.status === "pending" ? t("Asked. Waiting for a yes.") : b.status === "cancelled" ? t("Cancelled") : b.status === "declined" ? t("They couldn't take this one") : b.status === "no_show" ? t("Marked as missed")
      : !ahead ? t("All done") : sp.moved ? t("Moved. You're level again.") : sp.new ? t("You're booked. All level.") : t("You're booked");
  return (
    <Theme app={b.app}>
      <Header app={b.app} />
      <main id="main" className="wrap booked">
        <div className="booked-card">
          <Level value={b.status === "confirmed" || b.status === "completed" ? 0 : b.status === "pending" ? -0.4 : -1} size="lg" />
          <h1>{title}</h1>
          <p className="booked-when">{dayLong(b.starts_at, b.timezone, t.lang)}{t(", ")}{time(b.starts_at, b.timezone)}</p>
          <dl>
            <div><dt>{t("For")}</dt><dd><bdi>{b.service_name}</bdi></dd></div><div><dt>{t("With")}</dt><dd><bdi>{b.staff_name}</bdi></dd></div>
            <div><dt>{t("At")}</dt><dd><Link href={`/${b.app}/${b.slug}`}><bdi>{b.business}</bdi></Link><br /><bdi>{whereIs(b)}</bdi></dd></div>
            <div><dt>{t("Pay there")}</dt><dd><Charge cents={b.price_cents} currency={b.currency} view={only(view, b.currency)} /></dd></div>
            {b.note && <div><dt>{t("Your note")}</dt><dd><bdi>{b.note}</bdi></dd></div>}
            <div><dt>{t("Reference")}</dt><dd>{b.ref}</dd></div>
          </dl>
        </div>
        {ahead && (
          <section>
            <h2>{t("Need to change it?")}</h2>
            {canChange(b, b) ? (
              <>
                <p>{t("You can move or cancel until {day}, {time}.", { day: dayShort(changeDeadline(b, b), b.timezone, t.lang), time: time(changeDeadline(b, b), b.timezone) })}</p>
                <div className="row"><MoveBooking key={+b.starts_at} refCode={b.ref} service={b.service_id} zone={b.timezone} city={b.city} action={move.bind(null, b.ref)} /><a className="btn btn-quiet" href={`/booking/${b.ref}/calendar.ics`}>{t("Add to calendar")}</a><ActButton act={cancel.bind(null, b.ref)} label={t("Cancel it")} sure={t("Give up this time?")} /></div>
              </>
            ) : <><p>{t("It's within {n} hours, so call them:", { n: b.cancel_hours })} <Phone n={b.business_phone} /></p><a className="btn btn-quiet" href={`/booking/${b.ref}/calendar.ics`}>{t("Add to calendar")}</a></>}
          </section>
        )}
        {!live && b.status !== "completed" && <p><Link className="btn" href={`/${b.app}/${b.slug}/book?service=${b.service_id}`}>{t("Find another time")}</Link></p>}
        {canReview(b) && (
          <section id="review">
            {b.reviewed ? <><h2>{t("Thanks for the review")}</h2><p><Link className="btn" href={`/${b.app}/${b.slug}/book?service=${b.service_id}`}>{t("Book again")}</Link></p></> : (
              <><h2>{t("Leave a review")}</h2><ActionForm action={review.bind(null, b.ref)} submit={t("Post review")}><RatingInput /><label className="field"><span>{t("What should others know? (optional)")}</span><textarea name="body" rows={4} maxLength={1000} /></label></ActionForm><p className="soft small">{t("It shows your first name and the service, so leave out anything private.")}</p></>
            )}
          </section>
        )}
      </main>
      <Footer app={b.app} />
    </Theme>
  );
}
