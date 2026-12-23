"use client";
import { useT } from "@/components/i18n";
export default function Oops({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <main className="wrap narrow lost">
      <h1>{t("Something broke on our side")}</h1>
      <p>{t("Nothing you did. If you were booking, check My bookings before trying again.")}</p>
      <p className="row"><button className="btn" onClick={reset}>{t("Try again")}</button><a className="btn btn-quiet" href="/account">{t("My bookings")}</a></p>
    </main>
  );
}
