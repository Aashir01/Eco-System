import Link from "next/link";
import { saveSettings } from "@/app/actions/desk";
import { PositionField } from "@/components/desk-forms";
import { ActionForm } from "@/components/ui";
import { APPS, isPlan, PLANS } from "@/lib/apps";
import { requireBusiness } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";

export default async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const a = APPS[biz.app];
  const plan = PLANS[isPlan(biz.plan) ? biz.plan : "solo"];
  return (
    <section className="editor">
      <ActionForm action={saveSettings.bind(null, slug)} submit={t("Save settings")}>
        <h2>{t("Public page")}</h2>
        <label className="field"><span>{t("Name")}</span><input name="name" defaultValue={biz.name} required maxLength={80} /></label>
        <label className="field"><span>{t("One line about you")}</span><input name="tagline" defaultValue={biz.tagline} maxLength={90} /></label>
        <label className="field"><span>{t("About")}</span><textarea name="about" rows={4} defaultValue={biz.about} maxLength={1200} /></label>
        <label className="field"><span>{t("Street address")}</span><input name="address" defaultValue={biz.address} required maxLength={160} /></label>
        <label className="field"><span>{t("Area, such as Gulberg or Clifton")}</span><input name="area" defaultValue={biz.area} maxLength={60} /></label>
        <div className="trio"><label className="field"><span>{t("City")}</span><input name="city" defaultValue={biz.city} required maxLength={60} /></label><label className="field"><span>{t("Country")}</span><input name="country" defaultValue={biz.country} required maxLength={60} /></label><label className="field"><span>{t("Phone")}</span><input name="phone" type="tel" defaultValue={biz.phone} required maxLength={40} /></label></div>
        <PositionField lat={biz.lat} lng={biz.lng} />
        <label className="field"><span>{t("Who you see")}</span><select name="audience" defaultValue={biz.audience}><option value="everyone">{t("Everyone")}</option><option value="women">{t("Women only")}</option><option value="men">{t("Men only")}</option></select></label>
        {a.licence && <label className="field"><span>{t("{licence} (changing it hides your listing until we've checked it)", { licence: t(a.licence) })}</span><input name="licence" defaultValue={biz.licence} required maxLength={60} /></label>}
        <h2>{t("Booking rules")}</h2>
        <label className="check"><input type="checkbox" name="auto" defaultChecked={biz.auto_confirm} /> {t("Confirm online bookings without asking me")}</label>
        <label className="check"><input type="checkbox" name="walkins" defaultChecked={biz.walkins} /> {t("Take walk-ins, with tokens and a queue")}</label>
        <div className="pair"><label className="field"><span>{t("Shortest notice, in hours")}</span><input name="lead" type="number" min={0} max={336} defaultValue={Math.round(biz.lead_minutes / 60)} required /></label><label className="field"><span>{t("Customers can change until this many hours before")}</span><input name="cancel" type="number" min={0} max={336} defaultValue={biz.cancel_hours} required /></label></div>
        <p className="soft">{t("Time zone {zone}, prices in {currency}. These are fixed once you've opened, because bookings depend on them.", { zone: biz.timezone, currency: biz.currency })}</p>
      </ActionForm>
      <h2>{t("Plan")}</h2>
      <p>{t("You're on {plan}: {blurb}.", { plan: t(plan.name), blurb: t(plan.blurb).toLowerCase() })} <Link href="/business#plans">{t("Compare plans")}</Link>{process.env.SUPPORT_EMAIL && <> <a href={`mailto:${process.env.SUPPORT_EMAIL}?subject=Change%20plan%20for%20${encodeURIComponent(biz.name)}`}>{t("Ask us to change it")}</a></>}</p>
    </section>
  );
}
