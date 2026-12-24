import { connection } from "next/server";
import { countryPages, placeHref, type Places } from "@/lib/places";
import { api, PAGES, urlset, type SitemapSummary } from "@/lib/sitemaps";

/** One file of the sitemap: pages.xml, places.xml, companies.xml or jobs-<n>.xml. */
export async function GET(_request: Request, { params }: RouteContext<"/sitemaps/[file]">) {
  await connection();
  const { file } = await params;
  if (file === "pages.xml") return urlset(PAGES);
  if (file === "places.xml") {
    const places = await api<Places>("/api/places");
    const slugs = new Map(places.countries.map((c) => [c.code, c.slug]));
    return urlset([
      ...places.continents.map((c) => ({ path: placeHref(c.id) })),
      ...countryPages(places).map((c) => ({ path: placeHref(c.slug) })),
      ...places.cities.flatMap((c) => slugs.has(c.country) ? [{ path: placeHref(slugs.get(c.country)!, c.slug) }] : []),
    ]);
  }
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
