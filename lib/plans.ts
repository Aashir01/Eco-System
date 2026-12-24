import "server-only";
import { isPlan, PLANS, type PlanKey } from "./apps";
import { db, isDuplicate, one, q } from "./db";
import { FormError } from "./form";
import { reach } from "./whatsapp";
import type { Business } from "./types";

/** The plan a business has right now. A paid one that has run out counts as Solo. */
export const planOf = (biz: Pick<Business, "plan" | "plan_until">): PlanKey =>
  isPlan(biz.plan) && (!biz.plan_until || +biz.plan_until > Date.now()) ? biz.plan : "solo";

/** The wallet plan fees go to. It lives in the server's settings and not in the code. */
export function wallet() {
  const number = (process.env.EASYPAISA_NUMBER ?? "").trim();
  return number ? { number, name: (process.env.EASYPAISA_NAME ?? "").trim() } : null;
}

/** Our own WhatsApp, with the message started. */
export const supportChat = (text: string) => reach(process.env.SUPPORT_WHATSAPP ?? "", "Pakistan", text);

export type PlanPayment = {
  id: string; business_id: string; plan: PlanKey; months: number; amount_cents: number; currency: string; reference: string; sender: string;
  state: "waiting" | "confirmed" | "refused"; why: string; created_at: Date; decided_at: Date | null;
};
export const TERMS = [1, 3, 6, 12];

export const paymentsOf = (businessId: string) => q<PlanPayment>("select * from plan_payments where business_id = $1 order by created_at desc limit 12", [businessId]);
export const waitingPayments = () =>
  q<PlanPayment & { name: string; slug: string; on_plan: string; plan_until: Date | null }>(
    "select p.*, b.name, b.slug, b.plan as on_plan, b.plan_until from plan_payments p join businesses b on b.id = p.business_id where p.state = 'waiting' order by p.created_at limit 100");

export async function claim(biz: Business, userId: string, o: { plan: unknown; months: number; reference: string; sender: string }) {
  if (!isPlan(o.plan) || !PLANS[o.plan].prices.PKR) throw new FormError("Pick a plan.");
  if (!TERMS.includes(o.months)) throw new FormError("Pick how many months.");
  const reference = o.reference.replace(/[\s#-]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{6,30}$/.test(reference) || !/\d/.test(reference)) throw new FormError("That transaction ID doesn't look right. It's in the message Easypaisa sent you.");
  if (o.sender.replace(/\D/g, "").length < 10) throw new FormError("That phone number looks too short.");
  if (await one("select 1 from plan_payments where business_id = $1 and state = 'waiting'", [biz.id])) throw new FormError("We're still checking your last payment.");
  try {
    return (await one<PlanPayment>(
      "insert into plan_payments (business_id, plan, months, amount_cents, reference, sender, paid_by) values ($1, $2, $3, $4, $5, $6, $7) returning *",
      [biz.id, o.plan, o.months, PLANS[o.plan].prices.PKR * 100 * o.months, reference, o.sender, userId]))!;
  } catch (e) {
    if (isDuplicate(e)) throw new FormError("That transaction ID has already been used.");
    throw e;
  }
}

export type Decided = PlanPayment & { name: string; slug: string; email: string; lang: string; until: Date | null };

/** Confirms or refuses a payment once, even if two admins press at the same moment. */
export async function decide(id: string, adminId: string, yes: boolean, why = ""): Promise<Decided> {
  return (await db()).tx(async (t) => {
    const [p] = await t<PlanPayment>("update plan_payments set state = $2, why = $3, decided_by = $4, decided_at = now() where id = $1 and state = 'waiting' returning *", [id, yes ? "confirmed" : "refused", why, adminId]);
    if (!p) throw new FormError("Someone has already dealt with this payment.");
    // Paying early for the same plan adds to the time left. A different plan starts now.
    if (yes) await t(
      `update businesses set plan = $2, plan_until = (case when plan = $2 and plan_until > now() then plan_until else now() end) + make_interval(months => $3::int) where id = $1`, [p.business_id, p.plan, p.months]);
    const [b] = await t<{ name: string; slug: string; email: string; lang: string; until: Date | null }>("select b.name, b.slug, u.email, u.lang, b.plan_until as until from businesses b join users u on u.id = b.owner_id where b.id = $1", [p.business_id]);
    return { ...p, ...b };
  });
}
