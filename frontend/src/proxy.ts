import { NextResponse, type NextRequest } from "next/server";

/**
 * Tells the API who a request is from, for its limits (backend/src/limits.ts). Cloudflare, in front of the site,
 * gives the visitor's address in a header that the API's own host replaces, so it goes along under another name.
 * It's always set or taken away here: what a visitor sends under that name isn't believed.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  const visitor = headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (visitor) headers.set("x-visitor", visitor);
  else headers.delete("x-visitor");
  return NextResponse.next({ request: { headers } });
}

/** Only what the API limits: every other request goes straight to it, without running this. */
export const config = {
  matcher: [
    "/api/account/:step+",
    "/api/checkout",
    "/api/subscribers",
    "/api/ads/:token/refresh",
    // Buying an ad, which sends one. Reading the ads, on every jobs page, doesn't.
    { source: "/api/ads", has: [{ type: "header", key: "content-type" }] },
  ],
};
