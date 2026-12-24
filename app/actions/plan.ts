"use server";
import { revalidatePath } from "next/cache";
import { PLANS } from "@/lib/apps";
import { requireAdmin, requireBusiness, requireUser, tooMany } from "@/lib/auth";
import { q } from "@/lib/db";
import { FormError, int, isUuid, text, type FormState } from "@/lib/form";
import { dayLong, money } from "@/lib/format";
import { guard } from "@/lib/guard";
import { mark } from "@/lib/i18n/core";
import { tFor } from "@/lib/i18n/server";
import { baseUrl, mail } from "@/lib/mail";
import { claim, decide, wallet } from "@/lib/plans";

/** The owner has sent the money and tells us which transfer it was. */
export async function payPlan(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    const user = await requireUser(`/desk/${slug}/plan`);
    if (!wallet()) throw new FormError("Payments aren't open yet.");
    if (await tooMany(`pay:${biz.id}`, 10, 60)) throw new FormError("Too many tries. Wait an hour, or message us.");
    const p = await claim(biz, user.id, { plan: fd.get("plan"), months: int(fd, "months", "Months", 1, 12), reference: text(fd, "reference", "Transaction ID", { max: 40 }), sender: text(fd, "sender", "Phone number", { max: 40 }) });
    for (const a of await q<{ email: string; lang: string }>("select email, lang from users where role = 'admin'")) {
      const t = tFor(a.lang);
      await mail(a.email, t("Payment to check: {place}", { place: biz.name }), `${t(PLANS[p.plan].name)}, ${money(p.amount_cents, p.currency)}\n${t("Transaction ID")}: ${p.reference}\n\n${baseUrl()}/admin#payments`);
    }
    revalidatePath(`/desk/${slug}/plan`);
    return { ok: mark("Thanks. We'll check it and email you.") };
  });
}

export async function confirmPayment(id: string): Promise<FormState> {
  return guard(async () => {
    const admin = await requireAdmin();
    if (!isUuid(id)) throw new FormError("Someone has already dealt with this payment.");
    const p = await decide(id, admin.id, true);
    const t = tFor(p.lang);
    await mail(p.email, t("Payment received for {place}", { place: p.name }), `${t("You're on the {plan} plan until {day}.", { plan: t(PLANS[p.plan].name), day: dayLong(p.until!, "Asia/Karachi", t.lang) })}\n${money(p.amount_cents, p.currency)}, ${p.reference}\n\n${baseUrl()}/desk/${p.slug}/plan`);
    revalidatePath("/admin");
    return { ok: mark("Confirmed") };
  });
}

export async function refusePayment(id: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const admin = await requireAdmin();
    if (!isUuid(id)) throw new FormError("Someone has already dealt with this payment.");
    const why = text(fd, "why", "Reason", { max: 200 });
    const p = await decide(id, admin.id, false, why);
    const t = tFor(p.lang);
    await mail(p.email, t("We couldn't confirm your payment for {place}", { place: p.name }), `${t("The reason: {why}", { why })}\n${t("Transaction ID")}: ${p.reference}\n\n${t("You can check the details and send it again:")} ${baseUrl()}/desk/${p.slug}/plan`);
    revalidatePath("/admin");
    return { ok: mark("Saved##form") };
  });
}
