import type { Metadata } from "next";
import Link from "next/link";
import { hideReview, keepReview } from "@/app/actions/admin";
import { Stars } from "@/components/art";
import { ActButton, ActionForm } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { q } from "@/lib/db";
import { dayShort } from "@/lib/format";
import type { Review } from "@/lib/types";

export const metadata: Metadata = { title: "Reviews" };

export default async function AdminReviews({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const text = (await searchParams).q?.trim() ?? "";
  const list = await q<Review & { business: string; path: string }>(
    `select r.*, b.name as business, '/' || b.app || '/' || b.slug as path from reviews r join businesses b on b.id = r.business_id
     where $1 = '' or r.body ilike '%' || $1 || '%' or r.author ilike '%' || $1 || '%' or b.name ilike '%' || $1 || '%'
     order by (r.reported is not null) desc, r.created_at desc limit 100`, [text.replace(/[\\%_]/g, "\\$&")]);
  return (
    <div className="wrap narrow">
      <p><Link href="/admin">Back to admin</Link></p>
      <h1>Reviews</h1>
      <p>Reported ones come first. Hide a review for abuse, private details, or because it's fake. A poor rating on its own isn't a reason.</p>
      <form className="mini-search"><input name="q" defaultValue={text} placeholder="Words, author or business" aria-label="Search reviews" /><button className="btn btn-quiet">Search</button></form>
      <ul className="reviews review-desk">{list.map((r) => (
        <li key={r.id}>
          <p className="card-meta"><Stars rating={r.rating} /><b><Link href={r.path}>{r.business}</Link></b><span className="soft">{r.author}, {dayShort(r.created_at, "utc")}</span></p>
          <p>{r.body || <span className="soft">No text, just the stars.</span>}</p>
          {r.reported && <p className="notice">Reported by the business: {r.reported}</p>}
          {r.hidden_reason ? <div className="row"><span className="soft">Hidden: {r.hidden_reason}</span><ActButton act={keepReview.bind(null, r.id)} label="Put it back" /></div> : (
            <details className="edit"><summary>Hide this review</summary>
              <ActionForm action={hideReview.bind(null, r.id)} submit="Hide it"><label className="field"><span>Reason, which the author will see</span><input name="why" required maxLength={200} /></label></ActionForm></details>
          )}
          {r.reported && <ActButton act={keepReview.bind(null, r.id)} label="Leave it up" />}
        </li>
      ))}</ul>
      {!list.length && <p>Nothing matches.</p>}
    </div>
  );
}
