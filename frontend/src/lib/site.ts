// Change the name here and it updates everywhere. The second part gets its own colour.
export const SITE_NAME_PARTS = ["Remjob", "Hunt"] as const;
export const SITE_NAME = SITE_NAME_PARTS.join("");

/**
 * The site's public address, without a trailing slash: links in sitemaps, canonical tags and structured data use it.
 * SITE_URL overrides it; without it, a production build uses the live domain and `next dev` uses localhost.
 */
export const SITE_URL = (process.env.SITE_URL || (process.env.NODE_ENV === "production" ? "https://www.remjobhunt.com" : "http://localhost:3000")).replace(/\/+$/, "");
export const SITE_DESCRIPTION = "Startup and remote jobs from company careers pages, with pay wherever it's published. Apply on the company's own site.";

/** A path on this site as a full address: "/jobs" → "https://…/jobs". */
export const absolute = (path: string) => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/** Open Graph fields every page shares. A page that sets its own openGraph replaces the layout's, so it spreads these in. */
export const OPEN_GRAPH = { type: "website" as const, siteName: SITE_NAME, locale: "en_US", images: [{ url: "/images/alpine-lake.webp", alt: SITE_NAME }] };
