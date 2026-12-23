import { isApp, localApp } from "@/lib/apps";
import { LANGS } from "@/lib/i18n/core";
import { getT } from "@/lib/i18n/server";

/** Each app installs to the home screen under its own name, colour and icon. */
export async function GET(_: Request, { params }: { params: Promise<{ app: string }> }) {
  const { app } = await params;
  if (!isApp(app)) return new Response(null, { status: 404 });
  const t = await getT();
  const a = localApp(app, t);
  return Response.json(
    {
      id: `/${app}`, name: `${a.name}: ${a.trade}`, short_name: a.name, description: a.lede, start_url: `/${app}`, scope: "/", display: "standalone", lang: t.lang, dir: LANGS[t.lang].dir,
      background_color: a.colors.bg, theme_color: a.colors.field, icons: [{ src: `/${app}/mark.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" }],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
