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
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: { default: "Kilter: book everyone who looks after you", template: "%s | Kilter" },
  description: "Eight booking apps, one account. Dentists, doctors, salons, barbers, spas, physios, therapists and vets.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export const dynamic = "force-dynamic";

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
