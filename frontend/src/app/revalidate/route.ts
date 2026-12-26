import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";

/** What the API may say has changed: the names lib/cached.ts keeps things under. */
const TAGS = ["jobs", "places", "ads"];

/**
 * The API says here that jobs or ads changed (backend/src/site.ts), so the pages that keep them make a new copy at
 * their next visit. Only with the secret both sides have in REVALIDATE_SECRET; without one it's switched off, and
 * pages renew by the clock alone.
 */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || !same(given, secret)) return Response.json({ error: "Not found" }, { status: 404 });
  const body: unknown = await request.json().catch(() => null);
  const asked = (body as { tags?: unknown } | null)?.tags;
  const tags = TAGS.filter((tag) => Array.isArray(asked) && asked.includes(tag));
  // An ad has to be on the page when the brand that paid comes to look; jobs can be a visit behind.
  for (const tag of tags) revalidateTag(tag, tag === "ads" ? { expire: 0 } : "max");
  return Response.json({ tags });
}

function same(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}
