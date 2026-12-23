import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { joinQueue } from "@/app/actions/queue";
import { EmptyNote } from "@/components/cards";
import { KeepFresh } from "@/components/queue";
import { Header } from "@/components/shell";
import { ActionForm } from "@/components/ui";
import { isApp } from "@/lib/apps";
import { currentUser } from "@/lib/auth";
import { profile } from "@/lib/data";
import { duration, money, time } from "@/lib/format";
import { plural } from "@/lib/i18n/core";
import { getT, titled } from "@/lib/i18n/server";
import { openTokenOf, queueOf, takingNow, turnFor, waitText } from "@/lib/queue";

export const generateMetadata = titled("Take a token");

export default async function TakeToken({ params }: { params: Promise<{ app: string; slug: string }> }) {
  const t = await getT();
  const { app, slug } = await params;
  const p = isApp(app) ? await profile(app, slug) : null;
  if (!p || !isApp(app) || p.biz.status !== "live" || !p.biz.walkins) notFound();
  const { biz, services } = p;
  const user = await currentUser();
  const mine = user && (await openTokenOf(biz, user.id));
  if (mine) redirect(`/token/${mine.id}`);
  const k = await queueOf(biz);
  const open = takingNow(biz, k);
  const offer = services.map((s) => ({ ...s, turn: turnFor(k, { serviceId: s.id, minutes: s.duration_min + s.buffer_min, staffId: null, women: false }) }));
  const can = offer.filter((s) => s.turn);
  return (
    <>
      <Header app={app} />
      <main id="main" className="wrap narrow">
        <KeepFresh seconds={30} />
        <h1>{t("Take a token")}</h1>
        <p className="lede"><Link href={`/${app}/${slug}`}><bdi>{biz.name}</bdi></Link></p>
        {open && can.length ? <>
          <p>{k.waiting.length ? plural(t, k.waiting.length, "{n} person is waiting. Come when your turn is near and keep your place without sitting there.", "{n} people are waiting. Come when your turn is near and keep your place without sitting there.") : t("Nobody is waiting right now.")}{k.opens! > Date.now() && ` ${t("They open at {time}.", { time: time(k.opens!, biz.timezone) })}`}</p>
          <ActionForm action={joinQueue.bind(null, biz.id)} submit={t("Take a token")}>
            <fieldset><legend>{t("What for?")}</legend>
              <div className="options">{offer.map((s) => (
                <label key={s.id} className="option"><input type="radio" name="service" value={s.id} required disabled={!s.turn} defaultChecked={can.length === 1 && !!s.turn} />
                  <span><b><bdi>{s.name}</bdi></b><small>{duration(s.duration_min, t)}{t(", ")}{s.price_cents ? money(s.price_cents, biz.currency) : t("Free")}</small></span>
                  <span className="option-end"><small>{s.turn ? waitText(t, s.turn, biz.timezone) : t("No room left today")}</small></span></label>
              ))}</div>
            </fieldset>
            <label className="field"><span>{t("With")}</span><select name="staff"><option value="">{t("Anyone")}</option>{k.servers.some((s) => s.woman) && k.servers.some((s) => !s.woman) && <option value="women">{t("Any woman")}</option>}{k.servers.filter((s) => s.gaps.length).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <div className="pair">
              <label className="field"><span>{t("Your name")}</span><input name="name" autoComplete="name" defaultValue={user?.name} required maxLength={80} /></label>
              <label className="field"><span>{t("Phone")}</span><input name="phone" type="tel" autoComplete="tel" dir="ltr" defaultValue={user?.phone} required maxLength={40} /></label>
            </div>
            <p className="soft small">{t("The wait is a guess. People with a booking are seen at their time, so it can change.")}</p>
          </ActionForm>
        </> : (
          <EmptyNote title={t("No tokens right now")}>
            <p>{k.opens && !k.paused && k.opens > Date.now() ? t("They open at {time}. Tokens start two hours before.", { time: time(k.opens, biz.timezone) }) : t("They've stopped taking walk-ins for today.")}</p>
            <p><Link className="btn" href={`/${app}/${slug}/book`}>{t("Book a time instead")}</Link></p>
          </EmptyNote>
        )}
      </main>
    </>
  );
}
