import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Footer, Theme } from "@/components/shell";
import { APPS, isApp, localApp } from "@/lib/apps";
import { getT } from "@/lib/i18n/server";

type P = { params: Promise<{ app: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { app } = await params;
  if (!isApp(app)) return {};
  const a = localApp(app, await getT());
  return {
    title: { default: `${a.name}: ${a.headline}`, template: `%s | ${a.name}` },
    description: a.lede, applicationName: a.name,
    manifest: `/${app}/manifest.webmanifest`, icons: { icon: `/${app}/mark.svg` },
  };
}
export async function generateViewport({ params }: P): Promise<Viewport> {
  const { app } = await params;
  return { width: "device-width", initialScale: 1, themeColor: isApp(app) ? APPS[app].colors.field : undefined };
}

export default async function AppLayout({ children, params }: P & { children: React.ReactNode }) {
  const { app } = await params;
  if (!isApp(app)) notFound();
  return <Theme app={app}>{children}<Footer app={app} /></Theme>;
}
