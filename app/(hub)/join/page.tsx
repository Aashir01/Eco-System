import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { join } from "@/app/actions/auth";
import { ActionForm } from "@/components/ui";
import { currentUser, safeNext } from "@/lib/auth";
import { titled, getT } from "@/lib/i18n/server";
import { rich } from "@/components/rich";

export const generateMetadata = titled("Create an account");

export default async function Join({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const t = await getT();
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return (
    <div className="wrap narrow">
      <h1>{t("One account, every app")}</h1>
      <ActionForm action={join} submit={t("Create account")}>
        <input type="hidden" name="next" value={next} />
        <label className="field"><span>{t("Name")}</span><input name="name" autoComplete="name" required maxLength={120} /></label>
        <label className="field"><span>{t("Email")}</span><input name="email" type="email" autoComplete="email" required /></label>
        <label className="field"><span>{t("Phone (optional)")}</span><input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
        <label className="field"><span>{t("Password, at least 8 characters")}</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      </ActionForm>
      <p>{rich(t, "Already have one? <a>Sign in</a>", { a: (w) => <Link href={`/signin?next=${encodeURIComponent(next)}`}>{w}</Link> })}</p>
    </div>
  );
}
