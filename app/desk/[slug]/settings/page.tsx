import Link from "next/link";
import { saveSettings } from "@/app/actions/desk";
import { PositionField } from "@/components/desk-forms";
import { ActionForm } from "@/components/ui";
import { APPS, isPlan, PLANS } from "@/lib/apps";
import { requireBusiness } from "@/lib/auth";

export default async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const a = APPS[biz.app];
  const plan = PLANS[isPlan(biz.plan) ? biz.plan : "solo"];
  return (
    <section className="editor">
      <ActionForm action={saveSettings.bind(null, slug)} submit="Save settings">
        <h2>Public page</h2>
        <label className="field"><span>Name</span><input name="name" defaultValue={biz.name} required maxLength={80} /></label>
        <label className="field"><span>One line about you</span><input name="tagline" defaultValue={biz.tagline} maxLength={90} /></label>
        <label className="field"><span>About</span><textarea name="about" rows={4} defaultValue={biz.about} maxLength={1200} /></label>
        <label className="field"><span>Street address</span><input name="address" defaultValue={biz.address} required maxLength={160} /></label>
        <label className="field"><span>Area, such as Gulberg or Clifton</span><input name="area" defaultValue={biz.area} maxLength={60} /></label>
        <div className="trio"><label className="field"><span>City</span><input name="city" defaultValue={biz.city} required maxLength={60} /></label><label className="field"><span>Country</span><input name="country" defaultValue={biz.country} required maxLength={60} /></label><label className="field"><span>Phone</span><input name="phone" type="tel" defaultValue={biz.phone} required maxLength={40} /></label></div>
        <PositionField lat={biz.lat} lng={biz.lng} />
        <label className="field"><span>Who you see</span><select name="audience" defaultValue={biz.audience}><option value="everyone">Everyone</option><option value="women">Women only</option><option value="men">Men only</option></select></label>
        {a.licence && <label className="field"><span>{a.licence} (changing it hides your listing until we've checked it)</span><input name="licence" defaultValue={biz.licence} required maxLength={60} /></label>}
        <h2>Booking rules</h2>
        <label className="check"><input type="checkbox" name="auto" defaultChecked={biz.auto_confirm} /> Confirm online bookings without asking me</label>
        <div className="pair"><label className="field"><span>Shortest notice, in hours</span><input name="lead" type="number" min={0} max={336} defaultValue={Math.round(biz.lead_minutes / 60)} required /></label><label className="field"><span>Customers can change until this many hours before</span><input name="cancel" type="number" min={0} max={336} defaultValue={biz.cancel_hours} required /></label></div>
        <p className="soft">Time zone {biz.timezone}, prices in {biz.currency}. These are fixed once you've opened, because bookings depend on them.</p>
      </ActionForm>
      <h2>Plan</h2>
      <p>You're on {plan.name}: {plan.blurb.toLowerCase()}. <Link href="/business#plans">Compare plans</Link>{process.env.SUPPORT_EMAIL && <>, or <a href={`mailto:${process.env.SUPPORT_EMAIL}?subject=Change%20plan%20for%20${encodeURIComponent(biz.name)}`}>ask us to change it</a></>}.</p>
    </section>
  );
}
