import { APPS, isApp } from "@/lib/apps";

export async function GET(_: Request, { params }: { params: Promise<{ app: string }> }) {
  const { app } = await params;
  if (!isApp(app)) return new Response(null, { status: 404 });
  const { field, onField, spark } = APPS[app].colors;
  // The initial is drawn, not typed: an icon can't load the app's font.
  const L: Record<string, string> = {
    enamel: "M176 136H352M176 256H320M176 376H352M176 136V376", rounds: "M184 384V136H272A72 72 0 0 1 272 280H184M272 280L344 384", mane: "M152 384V136L256 288L360 136V384",
    fade: "M184 384V136H344M184 256H312", steep: "M344 168C300 116 176 124 176 192C176 272 344 240 344 324C344 396 208 400 164 340", limber: "M184 136V376H344",
    unpack: "M168 136V288A88 88 0 0 0 344 288V136", heel: "M168 136V384M344 136V384M168 256H344",
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${field}"/><path d="${L[app]}" fill="none" stroke="${onField}" stroke-width="58" stroke-linecap="round" stroke-linejoin="round"/><circle cx="416" cy="416" r="36" fill="${spark}"/></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
}
