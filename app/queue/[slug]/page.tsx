import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { KeepFresh, PrintButton } from "@/components/queue";
import { Theme } from "@/components/shell";
import { one } from "@/lib/db";
import { getT, titled } from "@/lib/i18n/server";
import { baseUrl } from "@/lib/mail";
import { queueOf, takingNow, turnFor, waitText } from "@/lib/queue";
import type { Business, Service } from "@/lib/types";
import { q } from "@/lib/db";

export const generateMetadata = titled("Now serving", { robots: { index: false } });

/** For a TV or tablet in the waiting room. Numbers only: nobody's name belongs on a wall. Printed, it's a door poster. */
export default async function Screen({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const biz = await one<Business>("select * from businesses where slug = $1 and status = 'live' and walkins", [slug]);
  if (!biz) notFound();
  const [k, services] = await Promise.all([queueOf(biz), q<Service>("select * from services where business_id = $1 and active", [biz.id])]);
  const turns = services.map((s) => turnFor(k, { serviceId: s.id, minutes: s.duration_min + s.buffer_min, staffId: null, women: false })).filter((x) => x !== null).sort((a, b) => a.at - b.at);
  const link = `${baseUrl()}/${biz.app}/${biz.slug}/queue`;
  const qr = await QRCode.toString(link, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  const next = k.waiting.slice(0, 8);
  return (
    <Theme app={biz.app}>
      <main id="main" className="screen">
        <KeepFresh seconds={10} />
        <h1><bdi>{biz.name}</bdi></h1>
        <section className="screen-now" aria-live="polite">
          <h2>{t("Now serving")}</h2>
          {k.serving.length ? <ul>{k.serving.map((s) => <li key={s.id}><b>{s.number}</b><span><bdi>{k.servers.find((x) => x.id === s.served_by)?.name}</bdi></span></li>)}</ul> : <p>{t("Nobody has been called yet.")}</p>}
          <h2>{t("Next")}</h2>
          <p className="screen-next">{next.length ? next.map((w) => <b key={w.id}>{w.number}</b>) : t("Nobody is waiting.")}</p>
        </section>
        <section className="screen-join">
          <h2>{t("Scan to take a token")}</h2>
          <div className="qr" role="img" aria-label={link} dangerouslySetInnerHTML={{ __html: qr }} />
          <p>{t("Take a number on your phone, then come when it's nearly your turn.")}</p>
          <p className="screen-wait"><b>{!takingNow(biz, k) || !turns.length ? t("No tokens right now") : t("Wait: {wait}", { wait: waitText(t, turns[0], biz.timezone) })}</b></p>
          <PrintButton />
        </section>
      </main>
    </Theme>
  );
}
