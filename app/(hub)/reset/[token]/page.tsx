import type { Metadata } from "next";
import { reset } from "@/app/actions/auth";
import { ActionForm } from "@/components/ui";
import { titled, getT } from "@/lib/i18n/server";

export const generateMetadata = titled("New password", { referrer: "no-referrer", robots: { index: false } });

export default async function Reset({ params }: { params: Promise<{ token: string }> }) {
  const t = await getT();
  const { token } = await params;
  return (
    <div className="wrap narrow">
      <h1>{t("Choose a new password")}</h1>
      <p>{t("This signs you out everywhere else.")}</p>
      <ActionForm action={reset.bind(null, token)} submit={t("Save password")}><label className="field"><span>{t("New password, at least 8 characters")}</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label></ActionForm>
    </div>
  );
}
