import type { Metadata, Viewport } from "next";
import "@fontsource-variable/hanken-grotesk/index.css";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/gabarito/index.css";
import "@fontsource-variable/literata/index.css";
import "@fontsource-variable/bodoni-moda/standard.css";
import "@fontsource-variable/big-shoulders/index.css";
import "@fontsource/marcellus/index.css";
import "@fontsource-variable/anybody/wdth.css";
import "@fontsource/young-serif/index.css";
import "@fontsource/bagel-fat-one/index.css";
import "@fontsource-variable/noto-nastaliq-urdu/index.css";
import { Speak } from "@/components/speak";
import { LANGS } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
    title: { default: `Kilter: ${t("book everyone who looks after you")}`, template: "%s | Kilter" },
    description: t("Eight booking apps, one account. Dentists, doctors, salons, barbers, spas, physios, therapists and vets."),
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export const dynamic = "force-dynamic";

export default async function Root({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return <html lang={lang} dir={LANGS[lang].dir}><body><Speak lang={lang}>{children}</Speak></body></html>;
}
