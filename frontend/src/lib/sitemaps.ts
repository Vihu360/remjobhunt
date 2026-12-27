import { ALL_LANDINGS } from "./landing";
import { COPYING_BANNED } from "./copying";
import { postPath, POSTS } from "./posts";
import { siteKey } from "./public-api";
import { absolute } from "./site";

const API = process.env.API_URL ?? "http://localhost:4000";

export interface SitemapSummary {
  jobFiles: number;
}

export async function api<T>(path: string): Promise<T> {
  const response = await fetch(new URL(path, API), { signal: AbortSignal.timeout(30_000), headers: siteKey() });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
}

/** Pages written by hand, with how important each is among them. */
export const PAGES: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/jobs", priority: 0.9 },
  { path: "/places", priority: 0.8 },
  { path: "/companies", priority: 0.7 },
  { path: "/remote-salaries", priority: 0.8 },
  { path: "/remote-work-report", priority: 0.8 },
  { path: "/pricing", priority: 0.6 },
  { path: "/about", priority: 0.5 },
  { path: "/terms", priority: 0.3 },
  { path: "/blogs", priority: 0.6 },
  ...POSTS.map((post) => ({ path: postPath(post), priority: 0.8 })),
  ...ALL_LANDINGS.map((l) => ({ path: l.path, priority: 0.9 })),
];

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function urlset(urls: { path: string; lastModified?: string; priority?: number }[]) {
  const body = urls.map(({ path, lastModified, priority }) =>
    `<url><loc>${escapeXml(absolute(path))}</loc>${lastModified ? `<lastmod>${lastModified}</lastmod>` : ""}${priority ? `<priority>${priority}</priority>` : ""}</url>`).join("\n");
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`);
}

export function sitemapIndex(paths: string[]) {
  const body = paths.map((path) => `<sitemap><loc>${escapeXml(absolute(path))}</loc></sitemap>`).join("\n");
  return xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>`);
}

/** Every sitemap opens with the ban on copying. */
function xml(text: string) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<!--\n${COPYING_BANNED.map(escapeXml).join("\n")}\n-->\n${text}`, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
