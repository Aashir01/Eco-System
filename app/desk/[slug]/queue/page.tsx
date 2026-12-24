import { DateTime } from "luxon";
import Link from "next/link";
import { addWalkin, callToken, finishToken, moveToken, pauseQueue, startWalkins } from "@/app/actions/queue";
import { EmptyNote } from "@/components/cards";
import { KeepFresh } from "@/components/queue";
import { Phone, WhatsApp } from "@/components/rich";
import { baseUrl } from "@/lib/mail";
import { aboutTurn, reach } from "@/lib/whatsapp";
import { ActButton, ActionForm } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { bookingsAt } from "@/lib/data";
import { q } from "@/lib/db";
import { time } from "@/lib/format";
import { plural } from "@/lib/i18n/core";
import { getT } from "@/lib/i18n/server";
import { canTake } from "@/lib/line";
import { queueOf, waitText } from "@/lib/queue";
import type { Service } from "@/lib/types";

export default async function QueueDesk({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz, role } = await requireBusiness(slug);
  if (!biz.walkins) {
    return <EmptyNote title={t("Walk-ins are off")}>
      <p>{t("Switch them on and people can take a token at the door or on their phone. They see how many are ahead and roughly how long it will be. Bookings keep their times.")}</p>
      {role === "owner" ? <ActButton act={startWalkins.bind(null, slug)} label={t("Take walk-ins")} tone="btn" /> : <p>{t("The owner can switch them on.")}</p>}
    </EmptyNote>;
  }
  const zone = biz.timezone;
  const day = DateTime.now().setZone(zone).startOf("day");
  const [k, today, services] = await Promise.all([
    queueOf(biz), bookingsAt(biz.id, day.toISO()!, day.plus({ days: 1 }).toISO()!),
    q<Service>("select * from services where business_id = $1 and active order by sort, name", [biz.id]),
  ]);
  const now = Date.now();
  const nameOf = (id: string | null) => k.servers.find((s) => s.id === id)?.name;
  const wish = (w: { staff_id: string | null; women: boolean }) => (w.staff_id ? t("wants {who}", { who: nameOf(w.staff_id) ?? "?" }) : w.women ? t("wants a woman") : null);
  const busy = (id: string) => k.serving.some((s) => s.served_by === id);
  return (
    <div className="queue">
      <KeepFresh />
      <div className="page-head">
        <h2>{plural(t, k.waiting.length, "{n} person waiting", "{n} people waiting")}</h2>
        <p className="row">
          <Link href={`/queue/${slug}`} target="_blank">{t("Waiting-room screen")}</Link>
          <ActButton act={pauseQueue.bind(null, slug, !k.paused)} label={k.paused ? t("Give out tokens again") : t("Stop new tokens today")} />
        </p>
      </div>
      {k.paused && <p className="notice">{t("People can't take new tokens on their phones today. You can still add someone here.")}</p>}
      <ul className="servers">
        {k.servers.map((s) => {
          const cur = k.serving.find((x) => x.served_by === s.id);
          const next = k.waiting.find((w) => canTake(s, { service: w.service_id, staff: w.staff_id, women: w.women }));
          const ahead = today.filter((b) => b.staff_id === s.id && b.source !== "walkin" && ["pending", "confirmed"].includes(b.status) && +b.ends_at > now);
          const due = ahead[0];
          if (!cur && !s.gaps.length && !due) return <li key={s.id} className="server server-off"><b><bdi>{s.name}</bdi></b><p className="soft">{t("Not working any more today")}</p></li>;
          return (
            <li key={s.id} className="server">
              <b><bdi>{s.name}</bdi></b>
              {cur ? <p><span className="token-no">{cur.number}</span> <bdi>{cur.name}</bdi><small><bdi>{cur.service}</bdi>{t(", ")}{t("since {time}", { time: time(cur.called_at!, zone) })}</small></p>
                : <p className="soft">{s.on ? t("Free##staff") : t("Not started yet")}</p>}
              {due && <p className="soft small">{+due.starts_at <= now ? t("Booking now: {customer} until {time}", { customer: due.customer_name, time: time(due.ends_at, zone) }) : t("Next booking: {time}, {customer}", { time: time(due.starts_at, zone), customer: due.customer_name })}</p>}
              <div className="row">
                {cur ? <>
                  <ActButton key={`n${cur.id}`} act={finishToken.bind(null, slug, cur.id, true)} label={next ? t("Done, call {n}", { n: next.number }) : t("Done")} tone="btn" />
                  {next && <ActButton key={`d${cur.id}`} act={finishToken.bind(null, slug, cur.id, false)} label={t("Done")} />}
                  <ActButton key={`m${cur.id}`} act={moveToken.bind(null, slug, cur.id, "missed")} label={t("Didn't come")} />
                </> : next ? <ActButton key={next.id} act={callToken.bind(null, slug, s.id, undefined)} label={t("Call {n}", { n: next.number })} tone="btn" /> : <span className="soft">{t("Nobody waiting for them")}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="queue-grid">
        <section>
          <h2>{t("In line")}</h2>
          {k.waiting.length === 0 && <p className="soft">{t("Nobody is waiting.")}</p>}
          <ol className="line">{k.waiting.map((w) => {
            const chat = w.phone && reach(w.phone, biz.country, aboutTurn(w, biz.name, t, baseUrl()));
            const by = k.servers.find((s) => s.id === w.turn?.staff && !busy(s.id)) ?? k.servers.find((s) => !busy(s.id) && canTake(s, { service: w.service_id, staff: w.staff_id, women: w.women }));
            return (
              <li key={w.id}>
                <span className="token-no">{w.number}</span>
                <span><b><bdi>{w.name}</bdi></b><small>{[w.service, wish(w)].filter(Boolean).join(t(", "))}</small>{w.phone && <Phone n={w.phone} />}</span>
                <span className="soft">{w.turn ? waitText(t, w.turn, zone) : t("No room left today")}</span>
                <span className="row">
                  {by && <ActButton act={callToken.bind(null, slug, by.id, w.id)} label={t("Call for {who}", { who: by.name.split(" ")[0] })} />}
                  <ActButton act={moveToken.bind(null, slug, w.id, "missed")} label={t("Didn't come")} />
                  {chat && <WhatsApp href={chat} label={t("WhatsApp: turn is near")} />}
                </span>
              </li>
            );
          })}</ol>
          {k.missed.length > 0 && <>
            <h3>{t("Called, but didn't come")}</h3>
            <ol className="line">{k.missed.map((w) => <li key={w.id}><span className="token-no">{w.number}</span><span><b><bdi>{w.name}</bdi></b><small><bdi>{w.service}</bdi></small></span><span /><span className="row"><ActButton act={moveToken.bind(null, slug, w.id, "waiting")} label={t("Put back in line")} /></span></li>)}</ol>
          </>}
          {k.done > 0 && <p className="soft">{plural(t, k.done, "{n} walk-in seen today.", "{n} walk-ins seen today.")}</p>}
        </section>
        <section className="gate">
          <h2>{t("Someone walked in")}</h2>
          <ActionForm action={addWalkin.bind(null, slug)} submit={t("Give them a token")} clears>
            <label className="field"><span>{t("Name")}</span><input name="name" required maxLength={80} autoComplete="off" /></label>
            <label className="field"><span>{t("Phone (optional)")}</span><input name="phone" type="tel" maxLength={40} autoComplete="off" dir="ltr" /></label>
            <label className="field"><span>{t("Service")}</span><select name="service" required>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className="field"><span>{t("With")}</span><select name="staff"><option value="">{t("Anyone")}</option>{k.servers.some((s) => s.woman) && k.servers.some((s) => !s.woman) && <option value="women">{t("Any woman")}</option>}{k.servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
