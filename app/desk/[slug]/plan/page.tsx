import Link from "next/link";
import { payPlan } from "@/app/actions/plan";
import { WhatsApp } from "@/components/rich";
import { ActionForm } from "@/components/ui";
import { PLANS, type PlanKey } from "@/lib/apps";
import { requireBusiness } from "@/lib/auth";
import { dayLong, dayShort, money } from "@/lib/format";
import { mark, plural } from "@/lib/i18n/core";
import { getT, titled } from "@/lib/i18n/server";
import { paymentsOf, planOf, supportChat, TERMS, wallet } from "@/lib/plans";

export const generateMetadata = titled("Plan");
const STATE = { waiting: mark("Being checked"), confirmed: mark("Received"), refused: mark("Not confirmed") };
const PILL = { waiting: "pending", confirmed: "live", refused: "suspended" };

export default async function Plan({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const now = planOf(biz);
  const list = await paymentsOf(biz.id);
  const waiting = list.find((p) => p.state === "waiting");
  const to = wallet();
  const paid = (Object.keys(PLANS) as PlanKey[]).filter((k) => PLANS[k].prices.PKR > 0);
  const ended = biz.plan !== now;
  const chat = supportChat(t("Hello, I have a question about the plan for {place}.", { place: biz.name }));
  return (
    <section className="editor">
      <h2>{t("Your plan")}</h2>
      <p>{t("You're on {plan}: {blurb}.", { plan: t(PLANS[now].name), blurb: t(PLANS[now].blurb).toLowerCase() })}{" "}
        {biz.plan_until && (ended ? t("Your paid plan ended on {day}. Your bookings and team are still here.", { day: dayLong(biz.plan_until, biz.timezone, t.lang) }) : t("It's paid until {day}.", { day: dayLong(biz.plan_until, biz.timezone, t.lang) }))}{" "}
        <Link href="/business#plans">{t("Compare plans")}</Link></p>
      {waiting ? <p className="notice">{t("We're checking your payment of {money}. We'll email you when it's done.", { money: money(waiting.amount_cents, waiting.currency) })}</p>
        : to && biz.currency === "PKR" ? <>
          <h2>{t("Pay with Easypaisa")}</h2>
          <ol className="steps">
            <li>{t("Pick a plan and how long below, and note the amount.")}</li>
            <li>{t("In your Easypaisa app, send that amount to this number:")} <b className="wallet" dir="ltr">{to.number}</b>{to.name && <> <bdi>{to.name}</bdi></>}</li>
            <li>{t("Come back here and enter the transaction ID from Easypaisa's message.")}</li>
          </ol>
          <ActionForm action={payPlan.bind(null, slug)} submit={t("I've sent it")}>
            <fieldset><legend>{t("Plan and time")}</legend>
              <table className="terms"><thead><tr><th />{paid.map((k) => <th key={k}>{t(PLANS[k].name)}</th>)}</tr></thead>
                <tbody>{TERMS.map((m) => <tr key={m}><th>{plural(t, m, "{n} month", "{n} months")}</th>{paid.map((k) => <td key={k}>{money(PLANS[k].prices.PKR * 100 * m, "PKR")}</td>)}</tr>)}</tbody></table>
              <div className="pair">
                <label className="field"><span>{t("Plan")}</span><select name="plan" defaultValue={paid.includes(now) ? now : paid[0]}>{paid.map((k) => <option key={k} value={k}>{t(PLANS[k].name)}</option>)}</select></label>
                <label className="field"><span>{t("How long")}</span><select name="months">{TERMS.map((m) => <option key={m} value={m}>{plural(t, m, "{n} month", "{n} months")}</option>)}</select></label>
              </div>
            </fieldset>
            <div className="pair">
              <label className="field"><span>{t("Transaction ID")}</span><input name="reference" required maxLength={40} autoComplete="off" dir="ltr" /></label>
              <label className="field"><span>{t("The number you paid from")}</span><input name="sender" type="tel" required maxLength={40} autoComplete="tel" dir="ltr" /></label>
            </div>
            <p className="soft small">{t("A person checks each payment, so it can take a day. Paying early for the same plan adds to the time you have. A different plan starts the day we confirm it, and time left on the old one is lost.")}</p>
          </ActionForm>
        </> : <p>{t("To change plan, message us.")}</p>}
      <p className="row">{chat && <WhatsApp href={chat} label={t("Ask us on WhatsApp")} />}{process.env.SUPPORT_EMAIL && <a href={`mailto:${process.env.SUPPORT_EMAIL}?subject=${encodeURIComponent(biz.name)}`}>{t("Email us")}</a>}</p>
      {list.length > 0 && <>
        <h2>{t("Your payments")}</h2>
        <div className="scroll"><table><thead><tr><th>{t("Date")}</th><th>{t("Plan")}</th><th>{t("Amount")}</th><th>{t("Transaction ID")}</th><th>{t("Status")}</th></tr></thead>
          <tbody>{list.map((p) => <tr key={p.id}><td>{dayShort(p.created_at, biz.timezone, t.lang)}</td><td>{t(PLANS[p.plan].name)}<small>{plural(t, p.months, "{n} month", "{n} months")}</small></td><td>{money(p.amount_cents, p.currency)}</td><td><bdi>{p.reference}</bdi></td><td><span className={`pill pill-${PILL[p.state]}`}>{t(STATE[p.state])}</span>{p.why && <small><bdi>{p.why}</bdi></small>}</td></tr>)}</tbody></table></div>
      </>}
    </section>
  );
}
