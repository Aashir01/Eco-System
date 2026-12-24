"use server";
import { revalidatePath } from "next/cache";
import { isPlan } from "@/lib/apps";
import { requireAdmin } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { FormError, isUuid, text, type FormState } from "@/lib/form";
import { baseUrl, mail } from "@/lib/mail";
import { tFor } from "@/lib/i18n/server";
import { mark } from "@/lib/i18n/core";
import { guard } from "@/lib/guard";

export async function setListing(id: string, status: "live" | "suspended") {
  await requireAdmin();
  if (!isUuid(id) || !["live", "suspended"].includes(status)) return;
  const row = await one<{ name: string; slug: string; email: string; lang: string }>(
    "update businesses b set status = $2 from users u where b.id = $1 and u.id = b.owner_id and b.status <> $2 returning b.name, b.slug, u.email, u.lang",
    [id, status],
  );
  if (row) {
    const live = status === "live";
    const t = tFor(row.lang);
    await mail(row.email, live ? t("{place} is live on Kilter", { place: row.name }) : t("{place} has been taken down", { place: row.name }),
      live ? `${t("People can find and book you now.")}\n\n${baseUrl()}/desk/${row.slug}` : `${t("Your listing is hidden and can't take new bookings.")} ${t("Reply to this email if you think that's a mistake.")}`);
  }
  revalidatePath("/admin");
}

export async function setPlan(id: string, fd: FormData) {
  await requireAdmin();
  const plan = fd.get("plan");
  if (isUuid(id) && isPlan(plan)) await q("update businesses set plan = $2, plan_until = null where id = $1", [id, plan]);
  revalidatePath("/admin");
}

/** Taken off the public page and out of the rating. The text and the reason stay on record. */
export async function hideReview(id: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    await requireAdmin();
    const why = text(fd, "why", "Reason", { max: 200 });
    const row = isUuid(id) && (await one<{ email: string | null; lang: string | null; name: string }>(
      `update reviews r set hidden_reason = $2, reported = null from businesses b where r.id = $1 and b.id = r.business_id
       returning b.name, (select email from users u where u.id = r.customer_id) as email, (select lang from users u where u.id = r.customer_id) as lang`, [id, why]));
    if (!row) throw new FormError("That review is gone.");
    const t = tFor(row.lang);
    if (row.email) await mail(row.email, t("Your review of {place} was taken down", { place: row.name }), `${t("The reason: {why}", { why })}\n\n${t("Reply to this email if you think that's a mistake.")}`);
    revalidatePath("/admin/reviews");
    return { ok: mark("Hidden") };
  });
}

/** Puts a hidden review back, or clears a report without touching the review. */
export async function keepReview(id: string): Promise<FormState> {
  return guard(async () => {
    await requireAdmin();
    if (isUuid(id)) await q("update reviews set hidden_reason = null, reported = null where id = $1", [id]);
    revalidatePath("/admin/reviews");
    return { ok: mark("Saved##form") };
  });
}
