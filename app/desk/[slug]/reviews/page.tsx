import { replyReview } from "@/app/actions/desk";
import { Stars } from "@/components/art";
import { EmptyNote } from "@/components/cards";
import { ActionForm } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { q } from "@/lib/db";
import { monthYear } from "@/lib/format";
import type { Review } from "@/lib/types";

export default async function Reviews({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { biz } = await requireBusiness(slug);
  const list = await q<Review & { service_name: string }>("select r.*, b.service_name from reviews r join bookings b on b.id = r.booking_id where r.business_id = $1 order by r.created_at desc limit 100", [biz.id]);
  if (!list.length) return <EmptyNote title="No reviews yet"><p>Customers can leave one after each visit.</p></EmptyNote>;
  return (
    <ul className="reviews desk-reviews">{list.map((r) => (
      <li key={r.id}><p className="card-meta"><Stars rating={r.rating} /><span className="soft">{r.author}, {monthYear(r.created_at)}, {r.service_name}</span></p><p>{r.body}</p>
        <ActionForm action={replyReview.bind(null, slug, r.id)} submit={r.reply ? "Update reply" : "Reply"} tone="btn btn-quiet"><label className="field"><span>Your public reply</span><textarea name="reply" rows={2} defaultValue={r.reply} maxLength={600} /></label></ActionForm></li>
    ))}</ul>
  );
}
