import { APPS, isApp } from "@/lib/apps";

/** Each app installs to the home screen under its own name, colour and icon. */
export async function GET(_: Request, { params }: { params: Promise<{ app: string }> }) {
  const { app } = await params;
  if (!isApp(app)) return new Response(null, { status: 404 });
  const a = APPS[app];
  return Response.json(
    {
      id: `/${app}`, name: `${a.name}: ${a.trade}`, short_name: a.name, description: a.lede, start_url: `/${app}`, scope: "/", display: "standalone",
      background_color: a.colors.bg, theme_color: a.colors.field, icons: [{ src: `/${app}/mark.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" }],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
