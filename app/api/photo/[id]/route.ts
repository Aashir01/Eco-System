import { one } from "@/lib/db";
import { isUuid } from "@/lib/form";

/** A photo never changes once it's uploaded, so browsers can keep it for good. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const size = new URL(req.url).searchParams.get("size") === "large" ? "large" : "small";
  const row = isUuid(id) ? await one<{ data: Uint8Array<ArrayBuffer> }>(`select ${size} as data from photos where id = $1`, [id]) : undefined;
  if (!row) return new Response(null, { status: 404 });
  return new Response(row.data, { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
}
