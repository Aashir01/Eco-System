"use client";
import { translator } from "@/lib/i18n/core";
import { client } from "@/lib/i18n/ur.client";
import { Speaks } from "./i18n";

const urdu = translator("ur", client);

/** Kept in its own file so <Speak> can load it only for Urdu. */
export function Urdu({ children }: { children: React.ReactNode }) {
  return <Speaks value={urdu}>{children}</Speaks>;
}
