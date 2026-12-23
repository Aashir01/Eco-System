import Link from "next/link";
import { deleteDocument, saveDocumentForm, setAskPublic } from "@/app/actions/assistant";
import { ActButton, ActionForm } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { q } from "@/lib/db";
import { dayShort, plural } from "@/lib/format";

type Doc = { id: string; title: string; body: string; public: boolean; updated_at: Date };

const Open = ({ on }: { on?: boolean }) => <label className="check"><input type="checkbox" name="open" defaultChecked={on} /> Customers can get answers from this</label>;

export default async function Documents({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const docs = await q<Doc>("select * from documents where business_id = $1 order by title", [biz.id]);
  return (
    <section className="editor">
      <p><Link href={`/desk/${slug}/assistant`}>Back to the assistant</Link></p>
      <h2>Documents</h2>
      <p>Anything you'd tell a new receptionist: late and missed visit rules, what to do before and after a treatment, payment, parking, common questions. Any language works. Don't add customers' records.</p>
      <details className="edit edit-new" open={!docs.length}><summary>Write or paste one</summary>
        <ActionForm key={`w${docs.length}`} action={saveDocumentForm.bind(null, slug, null)} submit="Save document">
          <label className="field"><span>Title</span><input name="title" required maxLength={120} /></label>
          <label className="field"><span>Text</span><textarea name="body" rows={8} dir="auto" required /></label><Open />
        </ActionForm></details>
      <details className="edit edit-new"><summary>Upload a PDF or text file</summary>
        <ActionForm key={`f${docs.length}`} action={saveDocumentForm.bind(null, slug, null)} submit="Upload">
          <label className="field"><span>File, up to 5 MB</span><input name="file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" required /></label>
          <label className="field"><span>Title (optional)</span><input name="title" maxLength={120} /></label><Open />
        </ActionForm></details>
      {docs.map((d) => (
        <details key={`${d.id}${+d.updated_at}`} className="edit"><summary><b>{d.title}</b><span className="soft">{d.public ? "Customers too" : "Only your team"}, {dayShort(d.updated_at, biz.timezone)}</span></summary>
          <ActionForm action={saveDocumentForm.bind(null, slug, d.id)} submit="Save">
            <label className="field"><span>Title</span><input name="title" defaultValue={d.title} required maxLength={120} /></label>
            <label className="field"><span>Text</span><textarea name="body" rows={10} dir="auto" defaultValue={d.body} required /></label><Open on={d.public} />
          </ActionForm>
          <div><ActButton act={deleteDocument.bind(null, slug, d.id)} label="Delete" sure="Delete this document?" /></div></details>
      ))}
      <h2>Questions from customers</h2>
      <p>Put a question box on your public page. It answers from your services, hours and free times, and from the {plural(docs.filter((d) => d.public).length, "document")} you've opened to customers. It never sees bookings, and it sends people to your phone number when it doesn't know. Customers can use up to half of your monthly questions.</p>
      <p className="row"><b>{biz.ask_public ? "The box is on." : "The box is off."}</b><ActButton act={setAskPublic.bind(null, slug, !biz.ask_public)} label={biz.ask_public ? "Turn it off" : "Turn it on"} /></p>
    </section>
  );
}
