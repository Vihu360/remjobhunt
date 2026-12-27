import { NextResponse, type NextRequest } from "next/server";

/**
 * Tells the API who a request is from, for its limits (backend/src/limits.ts), and that it came through this site
 * (SITE_KEY, backend/src/access.ts). Cloudflare, in front of the site, gives the visitor's address in a header that
 * the API's own host replaces, so it goes along under another name. Both are always set here: what a visitor sends
 * under those names isn't believed. A request without x-visitor is the site's own, so it's never left out.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-visitor", headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown");
  headers.set("x-site-key", process.env.SITE_KEY ?? "");
  return NextResponse.next({ request: { headers } });
}

/** Everything a browser asks the API for, but pictures, which are open, and webhooks, which are signed. */
export const config = { matcher: ["/api/((?!logos/|webhooks/|ads/[^/]+/image).*)"] };
