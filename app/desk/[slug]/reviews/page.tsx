import { replyReview, reportReview } from "@/app/actions/desk";
import { Stars } from "@/components/art";
import { EmptyNote } from "@/components/cards";
import { ActionForm } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { q } from "@/lib/db";
import { monthYear } from "@/lib/format";
import type { Review } from "@/lib/types";
import { getT } from "@/lib/i18n/server";

export default async function Reviews({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz } = await requireBusiness(slug);
  const list = await q<Review & { service_name: string }>("select r.*, b.service_name from reviews r join bookings b on b.id = r.booking_id where r.business_id = $1 order by r.created_at desc limit 100", [biz.id]);
  if (!list.length) return <EmptyNote title={t("No reviews yet")}><p>{t("Customers can leave one after each visit.")}</p></EmptyNote>;
  return (
    <ul className="reviews desk-reviews">{list.map((r) => (
      <li key={r.id}>{r.hidden_reason && <p className="notice">{t("We took this review down: {why}", { why: r.hidden_reason })}</p>}<p className="card-meta"><Stars rating={r.rating} /><span className="soft"><bdi>{r.author}</bdi>{t(", ")}{monthYear(r.created_at, t.lang)}{t(", ")}<bdi>{r.service_name}</bdi></span></p><p><bdi>{r.body}</bdi></p>
        <ActionForm action={replyReview.bind(null, slug, r.id)} submit={r.reply ? t("Update reply") : t("Reply")} tone="btn btn-quiet"><label className="field"><span>{t("Your public reply")}</span><textarea name="reply" rows={2} defaultValue={r.reply} maxLength={600} /></label></ActionForm>
        {r.reported ? <p className="soft">{t("You reported this. We're looking at it.")}</p> : !r.hidden_reason && <details><summary className="linkish">{t("Report this review")}</summary><ActionForm action={reportReview.bind(null, slug, r.id)} submit={t("Report it")} tone="btn btn-quiet"><label className="field"><span>{t("What's wrong with it?")}</span><input name="why" required maxLength={300} /></label></ActionForm></details>}</li>
    ))}</ul>
  );
}
