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

export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

export default async function BookingPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ new?: string; moved?: string }> }) {
  const { ref } = await params;
  const user = await requireUser(`/booking/${ref}`);
  const [b, sp, view] = await Promise.all([bookingByRef(ref), searchParams, currencyView()]);
  if (!b || b.customer_id !== user.id) notFound();
  const live = b.status === "pending" || b.status === "confirmed";
  const ahead = live && +b.starts_at > Date.now();
  const title =
    b.status === "pending" ? "Asked. Waiting for a yes." : b.status === "cancelled" ? "Cancelled" : b.status === "declined" ? "They couldn't take this one" : b.status === "no_show" ? "Marked as missed"
      : !ahead ? "All done" : sp.moved ? "Moved. You're level again." : sp.new ? "You're booked. All level." : "You're booked";
  return (
    <Theme app={b.app}>
      <Header app={b.app} />
      <main id="main" className="wrap booked">
        <div className="booked-card">
          <Level value={b.status === "confirmed" || b.status === "completed" ? 0 : b.status === "pending" ? -0.4 : -1} size="lg" />
          <h1>{title}</h1>
          <p className="booked-when">{dayLong(b.starts_at, b.timezone)}, {time(b.starts_at, b.timezone)}</p>
          <dl>
            <div><dt>For</dt><dd>{b.service_name}</dd></div><div><dt>With</dt><dd>{b.staff_name}</dd></div>
            <div><dt>At</dt><dd><Link href={`/${b.app}/${b.slug}`}>{b.business}</Link><br />{whereIs(b)}</dd></div>
            <div><dt>Pay there</dt><dd><Charge cents={b.price_cents} currency={b.currency} view={only(view, b.currency)} /></dd></div>
            {b.note && <div><dt>Your note</dt><dd>{b.note}</dd></div>}
            <div><dt>Reference</dt><dd>{b.ref}</dd></div>
          </dl>
        </div>
        {ahead && (
          <section>
            <h2>Need to change it?</h2>
            {canChange(b, b) ? (
              <>
                <p>You can move or cancel until {dayShort(changeDeadline(b, b), b.timezone)}, {time(changeDeadline(b, b), b.timezone)}.</p>
                <div className="row"><MoveBooking key={+b.starts_at} refCode={b.ref} service={b.service_id} zone={b.timezone} city={b.city} action={move.bind(null, b.ref)} /><a className="btn btn-quiet" href={`/booking/${b.ref}/calendar.ics`}>Add to calendar</a><ActButton act={cancel.bind(null, b.ref)} label="Cancel it" sure="Give up this time?" /></div>
              </>
            ) : <><p>It's within {b.cancel_hours} hours, so call them: <a href={`tel:${b.business_phone.replace(/[^\d+]/g, "")}`}>{b.business_phone}</a></p><a className="btn btn-quiet" href={`/booking/${b.ref}/calendar.ics`}>Add to calendar</a></>}
          </section>
        )}
        {!live && b.status !== "completed" && <p><Link className="btn" href={`/${b.app}/${b.slug}/book?service=${b.service_id}`}>Find another time</Link></p>}
        {canReview(b) && (
          <section id="review">
            {b.reviewed ? <><h2>Thanks for the review</h2><p><Link className="btn" href={`/${b.app}/${b.slug}/book?service=${b.service_id}`}>Book again</Link></p></> : (
              <><h2>Leave a review</h2><ActionForm action={review.bind(null, b.ref)} submit="Post review"><RatingInput /><label className="field"><span>What should others know? (optional)</span><textarea name="body" rows={4} maxLength={1000} /></label></ActionForm><p className="soft small">It shows your first name and the service, so leave out anything private.</p></>
            )}
          </section>
        )}
      </main>
      <Footer app={b.app} />
    </Theme>
  );
}
