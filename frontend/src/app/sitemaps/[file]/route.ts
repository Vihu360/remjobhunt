import { connection } from "next/server";
import { api, PAGES, urlset, type SitemapSummary } from "@/lib/sitemaps";

/** One file of the sitemap: pages.xml, companies.xml or jobs-<n>.xml. */
export async function GET(_request: Request, { params }: RouteContext<"/sitemaps/[file]">) {
  await connection();
  const { file } = await params;
  if (file === "pages.xml") return urlset(PAGES);
  if (file === "companies.xml") {
    const { companies } = await api<SitemapSummary>("/api/sitemap");
    return urlset(companies.map((c) => ({ path: `/companies/${encodeURIComponent(c.slug)}`, lastModified: c.lastModified })));
  }
  const jobs = /^jobs-(\d{1,4})\.xml$/.exec(file);
  if (jobs) {
    const { jobs: list } = await api<{ jobs: { id: string; lastModified: string }[] }>(`/api/sitemap/jobs/${jobs[1]}`);
    if (list.length) return urlset(list.map((j) => ({ path: `/jobs/${encodeURIComponent(j.id)}`, lastModified: j.lastModified })));
  }
  return new Response("Not found", { status: 404 });
}
