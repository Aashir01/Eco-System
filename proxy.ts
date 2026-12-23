import { NextResponse, type NextRequest } from "next/server";
import { isApp } from "@/lib/apps";

/** enamel.yourdomain.com opens Enamel, so each app can be sold under its own address. */
export function proxy(req: NextRequest) {
  const sub = (req.headers.get("host") ?? "").split(".")[0];
  if (isApp(sub) && req.nextUrl.pathname === "/") {
    const url = req.nextUrl.clone();
    url.pathname = `/${sub}`;
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

export const config = { matcher: "/" };
