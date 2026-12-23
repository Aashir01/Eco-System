import type { Metadata } from "next";
import { forgot } from "@/app/actions/auth";
import { ActionForm } from "@/components/ui";
import { titled, getT } from "@/lib/i18n/server";

export const generateMetadata = titled("Forgot password");

export default async function Forgot() {
  const t = await getT();
  return (
    <div className="wrap narrow">
      <h1>{t("Forgot your password?")}</h1>
      <ActionForm action={forgot} submit={t("Email me a link")}><label className="field"><span>{t("Email")}</span><input name="email" type="email" autoComplete="email" required /></label></ActionForm>
    </div>
  );
}
