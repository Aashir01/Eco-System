"use server";
import { revalidatePath } from "next/cache";
import { isPlan } from "@/lib/apps";
import { requireAdmin } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { FormError, guard, isUuid, text, type FormState } from "@/lib/form";
import { baseUrl, mail } from "@/lib/mail";

export async function setListing(id: string, status: "live" | "suspended") {
  await requireAdmin();
  if (!isUuid(id) || !["live", "suspended"].includes(status)) return;
  const row = await one<{ name: string; slug: string; email: string }>(
    "update businesses b set status = $2 from users u where b.id = $1 and u.id = b.owner_id and b.status <> $2 returning b.name, b.slug, u.email",
    [id, status],
  );
  if (row) {
    const live = status === "live";
    await mail(row.email, live ? `${row.name} is live on Kilter` : `${row.name} has been taken down`,
      live ? `People can find and book you now.\n\n${baseUrl()}/desk/${row.slug}` : "Your listing is hidden and can't take new bookings. Reply to this email if you think that's a mistake.");
  }
  revalidatePath("/admin");
}

export async function setPlan(id: string, fd: FormData) {
  await requireAdmin();
  const plan = fd.get("plan");
  if (isUuid(id) && isPlan(plan)) await q("update businesses set plan = $2 where id = $1", [id, plan]);
  revalidatePath("/admin");
}

/** Taken off the public page and out of the rating. The text and the reason stay on record. */
export async function hideReview(id: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    await requireAdmin();
    const why = text(fd, "why", "Reason", { max: 200 });
    const row = isUuid(id) && (await one<{ email: string | null; name: string }>(
      `update reviews r set hidden_reason = $2, reported = null from businesses b where r.id = $1 and b.id = r.business_id
       returning b.name, (select email from users u where u.id = r.customer_id) as email`, [id, why]));
    if (!row) throw new FormError("That review is gone.");
    if (row.email) await mail(row.email, `Your review of ${row.name} was taken down`, `The reason: ${why}\n\nReply to this email if you think that's a mistake.`);
    revalidatePath("/admin/reviews");
    return { ok: "Hidden" };
  });
}

/** Puts a hidden review back, or clears a report without touching the review. */
export async function keepReview(id: string): Promise<FormState> {
  return guard(async () => {
    await requireAdmin();
    if (isUuid(id)) await q("update reviews set hidden_reason = null, reported = null where id = $1", [id]);
    revalidatePath("/admin/reviews");
    return { ok: "Saved" };
  });
}
