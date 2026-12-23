import Link from "next/link";
import { deleteDocument, saveDocumentForm, setAskPublic } from "@/app/actions/assistant";
import { ActButton, ActionForm } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { q } from "@/lib/db";
import { dayShort } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { plural, type T } from "@/lib/i18n/core";

type Doc = { id: string; title: string; body: string; public: boolean; updated_at: Date };

const Open = ({ on, t }: { on?: boolean; t: T }) => <label className="check"><input type="checkbox" name="open" defaultChecked={on} /> {t("Customers can get answers from this")}</label>;

export default async function Documents({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const docs = await q<Doc>("select * from documents where business_id = $1 order by title", [biz.id]);
  return (
    <section className="editor">
      <p><Link href={`/desk/${slug}/assistant`}>{t("Back to the assistant")}</Link></p>
      <h2>{t("Documents")}</h2>
      <p>{t("Anything you'd tell a new receptionist: late and missed visit rules, what to do before and after a treatment, payment, parking, common questions. Any language works. Don't add customers' records.")}</p>
      <details className="edit edit-new" open={!docs.length}><summary>{t("Write or paste one")}</summary>
        <ActionForm key={`w${docs.length}`} action={saveDocumentForm.bind(null, slug, null)} submit={t("Save document")}>
          <label className="field"><span>{t("Title")}</span><input name="title" required maxLength={120} /></label>
          <label className="field"><span>{t("Text")}</span><textarea name="body" rows={8} dir="auto" required /></label><Open t={t} />
        </ActionForm></details>
      <details className="edit edit-new"><summary>{t("Upload a PDF or text file")}</summary>
        <ActionForm key={`f${docs.length}`} action={saveDocumentForm.bind(null, slug, null)} submit={t("Upload")}>
          <label className="field"><span>{t("File, up to 5 MB")}</span><input name="file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" required /></label>
          <label className="field"><span>{t("Title (optional)")}</span><input name="title" maxLength={120} /></label><Open t={t} />
        </ActionForm></details>
      {docs.map((d) => (
        <details key={`${d.id}${+d.updated_at}`} className="edit"><summary><b><bdi>{d.title}</bdi></b><span className="soft">{d.public ? t("Customers too") : t("Only your team")}{t(", ")}{dayShort(d.updated_at, biz.timezone, t.lang)}</span></summary>
          <ActionForm action={saveDocumentForm.bind(null, slug, d.id)} submit={t("Save")}>
            <label className="field"><span>{t("Title")}</span><input name="title" defaultValue={d.title} required maxLength={120} /></label>
            <label className="field"><span>{t("Text")}</span><textarea name="body" rows={10} dir="auto" defaultValue={d.body} required /></label><Open on={d.public} t={t} />
          </ActionForm>
          <div><ActButton act={deleteDocument.bind(null, slug, d.id)} label={t("Delete")} sure={t("Delete this document?")} /></div></details>
      ))}
      <h2>{t("Questions from customers")}</h2>
      <p>{plural(t, docs.filter((d) => d.public).length, "Put a question box on your public page. It answers from your services, hours and free times, and from the one document you've opened to customers.", "Put a question box on your public page. It answers from your services, hours and free times, and from the {n} documents you've opened to customers.")} {t("It never sees bookings, and it sends people to your phone number when it doesn't know. Customers can use up to half of your monthly questions.")}</p>
      <p className="row"><b>{biz.ask_public ? t("The box is on.") : t("The box is off.")}</b><ActButton act={setAskPublic.bind(null, slug, !biz.ask_public)} label={biz.ask_public ? t("Turn it off") : t("Turn it on")} /></p>
    </section>
  );
}
