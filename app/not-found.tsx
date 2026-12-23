import Link from "next/link";
import { Header, Theme } from "@/components/shell";
import { Level } from "@/components/level";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <Theme>
      <Header />
      <main id="main" className="wrap narrow lost"><Level value={-1} size="lg" /><h1>{t("Off kilter")}</h1><p>{t("That page isn't here, or it isn't yours to see.")}</p><p><Link className="btn" href="/">{t("Back to all the apps")}</Link></p></main>
    </Theme>
  );
}
