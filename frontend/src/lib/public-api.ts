import { unstable_rethrow } from "next/navigation";

/**
 * The site's own requests to the jobs API, for what everyone may see. No cookie, session or anything else about
 * the visitor goes along, so an answer can be shared and kept (lib/cached.ts). What a person's premium adds is
 * asked for by their own browser instead: lib/unlocked.ts.
 */

const API = process.env.API_URL ?? "http://localhost:4000";

/** Says that a request is the site's own: the API gives lists to nobody else (backend/src/access.ts). Only ever read on the server. */
export const siteKey = (): Record<string, string> => (process.env.SITE_KEY ? { "x-site-key": process.env.SITE_KEY } : {});

/** Fields that come with premium, as PREMIUM_FIELDS in backend/src/premium.ts lists them. */
const PREMIUM_FIELDS = new Set(["applyUrl", "fullDescription", "founders", "founderPosts", "website", "careersUrl", "companyRoles", "hiring"]);
const hasContent = (value: unknown) => value != null && !(Array.isArray(value) && value.length === 0);

/**
 * The API already leaves these out for a request like ours. Checked again here because these pages are shared:
 * an API set to give everyone premium (IS_PREMIUM=true, for trying it) must not end up in them.
 */
function publicOnly(data: unknown): unknown {
  if (Array.isArray(data)) return data.map(publicOnly);
  if (data === null || typeof data !== "object") return data;
  const held: string[] = [];
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!PREMIUM_FIELDS.has(key)) copy[key] = publicOnly(value);
    else if (hasContent(value)) held.push(key);
  }
  if (held.length) copy.locked = [...((data as { locked?: string[] }).locked ?? []), ...held];
  return copy;
}

/** An answer everyone may see. Null when there's nothing at that address; throws when the API can't be reached. */
export async function readPublic<T>(path: string): Promise<T | null> {
  const response = await fetch(new URL(path, API), { signal: AbortSignal.timeout(8000), headers: siteKey() });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return publicOnly(await response.json()) as T;
}

/** The same, for a part of a page that can go without: null, logged, when the API can't be reached. */
export async function readPublicOr<T>(path: string): Promise<T | null> {
  try {
    return await readPublic<T>(path);
  } catch (error) {
    // Next ends a request this way when it stops rendering a page ahead of time: not a failure.
    unstable_rethrow(error);
    console.error("Could not load from the jobs API:", error);
    return null;
  }
}
