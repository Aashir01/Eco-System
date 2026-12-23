"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "./i18n";

/** Asks for the position only when pressed, and rounds it to about a kilometre before it goes anywhere. */
export function NearMe({ path, params, on }: { path: string; params: Record<string, string>; on: boolean }) {
  const t = useT();
  const router = useRouter();
  const [said, setSaid] = useState("");
  const go = (extra: Record<string, string>) => router.push(`${path}?${new URLSearchParams({ ...params, ...extra })}`);
  if (on) return <button type="button" className="chip" aria-pressed="true" onClick={() => go({})}>{t("Near me")}</button>;
  return (
    <>
      <button type="button" className="chip" aria-pressed="false" onClick={() => {
        setSaid(t("Finding you…"));
        navigator.geolocation.getCurrentPosition(
          (p) => { setSaid(""); go({ near: `${p.coords.latitude.toFixed(2)},${p.coords.longitude.toFixed(2)}`, sort: "near" }); },
          () => setSaid(t("Your device didn't share its position. Pick an area instead.")), { timeout: 15_000 });
      }}>{t("Near me")}</button>
      <span role="status">{said}</span>
    </>
  );
}
