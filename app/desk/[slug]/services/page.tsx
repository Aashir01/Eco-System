import { saveService } from "@/app/actions/desk";
import { ActionForm } from "@/components/ui";
import { APPS } from "@/lib/apps";
import { requireBusiness } from "@/lib/auth";
import { q } from "@/lib/db";
import { duration, money } from "@/lib/format";
import type { Business, Service, Staff } from "@/lib/types";
import { getT } from "@/lib/i18n/server";

async function Fields({ biz, s, team, offers }: { biz: Business; s?: Service; team: Staff[]; offers: string[] }) {
  const t = await getT();
  return (
    <>
      <div className="pair"><label className="field"><span>{t("Name")}</span><input name="name" defaultValue={s?.name} required maxLength={80} /></label>
        <label className="field"><span>{t("Kind")}</span><select name="category" defaultValue={s?.category}>{APPS[biz.app].categories.map((c) => <option key={c.key} value={c.key}>{t(c.label)}</option>)}</select></label></div>
      <label className="field"><span>{t("Description")}</span><input name="description" defaultValue={s?.description} maxLength={240} /></label>
      <div className="quad">
        <label className="field"><span>{t("Minutes")}</span><input name="minutes" type="number" min={5} max={600} defaultValue={s?.duration_min ?? 45} required /></label>
        <label className="field"><span>{t("Clean-up minutes")}</span><input name="buffer" type="number" min={0} max={180} defaultValue={s?.buffer_min ?? 5} required /></label>
        <label className="field"><span>{t("Price in {currency}", { currency: biz.currency })}</span><input name="price" inputMode="decimal" defaultValue={s ? s.price_cents / 100 : ""} required /></label>
        <label className="field"><span>{t("Due again after (weeks)")}</span><input name="rhythm" type="number" min={1} max={260} defaultValue={s?.rhythm_weeks ?? ""} /></label>
      </div>
      <fieldset className="checks"><legend>{t("Who offers it")}</legend>{team.map((p) => <label key={p.id}><input type="checkbox" name="staff" value={p.id} defaultChecked={s ? offers.includes(p.id) : true} /> <bdi>{p.name}</bdi></label>)}</fieldset>
      <label className="check"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /> {t("Open for booking")}</label>
    </>
  );
}

export default async function Services({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const [services, team, links] = await Promise.all([
    q<Service>("select * from services where business_id = $1 order by active desc, sort, name", [biz.id]),
    q<Staff>("select * from staff where business_id = $1 and active order by sort, name", [biz.id]),
    q<{ service_id: string; staff_id: string }>("select x.* from staff_services x join staff s on s.id = x.staff_id where s.business_id = $1", [biz.id]),
  ]);
  return (
    <section className="editor">
      <details className="edit edit-new"><summary>{t("Add a service")}</summary><ActionForm key={services.length} action={saveService.bind(null, slug, null)} submit={t("Add service")}><Fields biz={biz} team={team} offers={[]} /></ActionForm></details>
      {services.map((s) => (
        <details key={s.id} className="edit"><summary><b><bdi>{s.name}</bdi></b><span className="soft">{duration(s.duration_min, t)}{t(", ")}{s.price_cents ? money(s.price_cents, biz.currency) : t("free")}{!s.active && t(", hidden")}</span></summary>
          <ActionForm action={saveService.bind(null, slug, s.id)} submit={t("Save")}><Fields biz={biz} s={s} team={team} offers={links.filter((l) => l.service_id === s.id).map((l) => l.staff_id)} /></ActionForm></details>
      ))}
    </section>
  );
}
