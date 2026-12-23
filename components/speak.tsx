"use client";
import dynamic from "next/dynamic";
import type { Lang } from "@/lib/i18n/core";

// Loaded only when it's shown, so people reading English never download the Urdu words.
const Urdu = dynamic(() => import("./i18n-ur").then((m) => m.Urdu));

export function Speak({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return lang === "ur" ? <Urdu>{children}</Urdu> : children;
}
