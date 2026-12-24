import { connection } from "next/server";
import { api, sitemapIndex, type SitemapSummary } from "@/lib/sitemaps";

/** The sitemap index: hand-written pages, places with jobs, companies hiring now, and every job, in files of up to 40,000. */
export async function GET() {
  // Jobs change every hour: read at request time, never at build.
  await connection();
  const { jobFiles } = await api<SitemapSummary>("/api/sitemap");
  return sitemapIndex([
    "/sitemaps/pages.xml",
    "/sitemaps/places.xml",
    "/sitemaps/companies.xml",
    ...Array.from({ length: jobFiles }, (_, i) => `/sitemaps/jobs-${i}.xml`),
  ]);
}
