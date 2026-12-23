import Link from "next/link";
import { notFound } from "next/navigation";
import { leaveQueue } from "@/app/actions/queue";
import { KeepFresh } from "@/components/queue";
import { Phone } from "@/components/rich";
import { Footer, Header, Theme } from "@/components/shell";
import { ActButton } from "@/components/ui";
import { one } from "@/lib/db";
import { whereIs } from "@/lib/format";
import { plural } from "@/lib/i18n/core";
import { getT, titled } from "@/lib/i18n/server";
import { aheadOf, queueOf, tokenById, waitText } from "@/lib/queue";
import type { Business } from "@/lib/types";

export const generateMetadata = titled("Your token", { robots: { index: false } });

export default async function TokenPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const token = await tokenById((await params).id);
  if (!token) notFound();
  const biz = (await one<Business>("select * from businesses where id = $1", [token.business_id]))!;
  const live = token.today && ["waiting", "serving"].includes(token.state);
  const k = live ? await queueOf(biz) : null;
  const ahead = k ? aheadOf(k, token.id) : 0;
  const turn = k?.waiting.find((w) => w.id === token.id)?.turn ?? null;
  const who = k?.servers.find((s) => s.id === token.served_by)?.name;
  const place = `/${biz.app}/${biz.slug}`;
  return (
    <Theme app={biz.app}>
      <Header app={biz.app} />
      <main id="main" className="wrap booked">
        {live && <KeepFresh />}
        <div className="booked-card token-card" aria-live="polite">
          <p>{t("Your token")}</p>
          <p className="token-big">{token.number}</p>
          {token.state === "serving" && token.today ? <h1>{who ? t("It's your turn with {who}", { who }) : t("It's your turn")}</h1>
            : token.state === "waiting" && token.today ? <>
              <h1>{ahead ? plural(t, ahead, "{n} person ahead of you", "{n} people ahead of you") : t("You're next")}</h1>
              <p className="booked-when">{turn ? waitText(t, turn, biz.timezone) : t("They may not get to you today")}</p>
            </>
            : <h1>{!token.today && token.state !== "done" ? t("This token was for another day") : token.state === "done" ? t("All done. Thanks for coming.") : token.state === "missed" ? t("They called you and you weren't there") : t("You've left the queue.")}</h1>}
          <p><bdi>{token.service}</bdi><br /><Link href={place}><bdi>{biz.name}</bdi></Link>{t(", ")}<bdi>{whereIs(biz)}</bdi></p>
        </div>
        {token.state === "missed" && token.today && <p>{t("Tell the desk you're here and they can put you back in line with the same number.")} {biz.phone && <Phone n={biz.phone} />}</p>}
        {live && token.state === "waiting" && <>
          <p>{t("This page keeps itself up to date. The wait is a guess, because people with a booking are seen at their time. Be there a little early.")}</p>
          <div className="row">{biz.phone && <Phone n={biz.phone} />}<ActButton act={leaveQueue.bind(null, token.id)} label={t("Leave the queue")} sure={t("Give up your place?")} /></div>
        </>}
        {!live && <p className="row"><Link className="btn" href={`${place}/book`}>{t("Book a time")}</Link>{token.state !== "done" && token.today && <Link className="btn btn-quiet" href={`${place}/queue`}>{t("Take a new token")}</Link>}</p>}
      </main>
      <Footer app={biz.app} />
    </Theme>
  );
}
