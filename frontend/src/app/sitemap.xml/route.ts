import { connection } from "next/server";
import { api, sitemapIndex, type SitemapSummary } from "@/lib/sitemaps";

/** The sitemap index: hand-written pages, places with jobs, and every job, in files of up to 40,000. Not companies: that list is premium. */
export async function GET() {
  // Jobs change every hour: read at request time, never at build.
  await connection();
  const { jobFiles } = await api<SitemapSummary>("/api/sitemap");
  return sitemapIndex([
    "/sitemaps/pages.xml",
    "/sitemaps/places.xml",
    ...Array.from({ length: jobFiles }, (_, i) => `/sitemaps/jobs-${i}.xml`),
  ]);
}
