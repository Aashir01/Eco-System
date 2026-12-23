"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useT } from "./i18n";

/** Keeps a page about the queue up to date while someone is looking at it. */
export function KeepFresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const look = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = setInterval(look, seconds * 1000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [router, seconds]);
  return null;
}

export function PrintButton() {
  const t = useT();
  return <button type="button" className="btn btn-quiet" onClick={() => window.print()}>{t("Print it for the door")}</button>;
}
