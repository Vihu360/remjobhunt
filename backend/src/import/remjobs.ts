import { prisma } from "../db.ts";
import type { ImportedJob } from "./ats.ts";
import { companyKey, resolveCompanies } from "./direct-boards.ts";
import { loadListing } from "./run.ts";
import { decodeEntities } from "./text.ts";

/**
 * remjobs.works, read only to learn which companies are hiring: its company pages name each
 * company, its website and its open job titles. That is what the board search needs to find the
 * company's own board, where the jobs are read from. Its jobs and text are never shown.
 *
 * Only pages its robots.txt allows are read: the company sitemaps and the company pages, one
 * at a time per worker with a pause. Its /api/ (where apply links come from) is closed to robots
 * and not used. A company page is read once, then again only when its sitemap says it changed
 * (or after UNDATED_RECHECK_DAYS if the sitemap gives no date). The board search is repeated from
 * the saved names and never reads the site.
 */

const SITE = "https://www.remjobs.works";
const UA = "RemotejobsImporter/0.1";
const UNDATED_RECHECK_DAYS = 30;
const DAY = 86_400_000;

/** New pages, and pages changed since we last read them. Exported for tests. */
export function needsReading(changed: number | null, lastRead: number | undefined, now = Date.now()) {
  if (lastRead === undefined) return true;
  if (changed === null) return now - lastRead > UNDATED_RECHECK_DAYS * DAY;
  return changed > lastRead;
}
const PAUSE_MS = 1200;
const WORKERS = 2;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getText(url: string) {
  const response = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.text();
}

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodeEntities(m[1]).trim());

/** A sitemap's pages with their last-changed time (null when not given). Exported for tests. */
export function sitemapEntries(xml: string): { url: string; changed: number | null }[] {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, entry]) => {
    const url = entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
    if (!url) return [];
    const changed = Date.parse(entry.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? "");
    return [{ url: decodeEntities(url).trim(), changed: Number.isNaN(changed) ? null : changed }];
  });
}

/** Company pages from the site's company sitemaps, with when each last changed. */
async function companyPages() {
  const index = locs(await getText(`${SITE}/sitemap-index.xml`)).filter((url) => /\/sitemaps\/companies\/\d+\.xml$/.test(url));
  const pages = new Map<string, number | null>();
  for (const sitemap of index) {
    for (const { url, changed } of sitemapEntries(await getText(sitemap))) if (/\/company\/[^/]+$/.test(url)) pages.set(url, changed);
    await sleep(PAUSE_MS);
  }
  return [...pages].map(([url, changed]) => ({ url, slug: url.split("/company/")[1], changed }));
}

/** A company page's name, website and job titles, from its structured data. Exported for tests. */
export function parseCompanyPage(html: string): { name: string | null; website: string | null; titles: string[] } {
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    let data: any;
    try {
      data = JSON.parse(json);
    } catch {
      continue;
    }
    const graph: any[] = data?.["@graph"] ?? (Array.isArray(data) ? data : [data]);
    const org = graph.find((item) => item?.["@type"] === "Organization");
    const list = graph.find((item) => item?.["@type"] === "ItemList");
    if (!org) continue;
    const titles = (list?.itemListElement ?? []).map((item: any) => decodeEntities(String(item?.name ?? "")).trim()).filter(Boolean);
    const website = typeof org.url === "string" && /^https?:\/\//.test(org.url) && !org.url.includes("remjobs.works") ? org.url : null;
    return { name: decodeEntities(String(org.name ?? "")).trim() || null, website, titles: [...new Set<string>(titles)] };
  }
  return { name: null, website: null, titles: [] };
}

/**
 * Reads new and changed company pages into the saved listing, then searches for the
 * boards of companies not yet searched for. Imports use the boards found; they don't read the site.
 */
export async function discoverRemjobs(log: (line: string) => void = () => {}) {
  const pages = await companyPages();
  const lastRead = new Map((await prisma.discoveryListing.groupBy({ by: ["companySlug"], where: { source: "remjobs" }, _max: { seenAt: true } }))
    .map((row) => [row.companySlug, row._max.seenAt?.getTime() ?? 0]));
  const queue = pages.filter((page) => needsReading(page.changed, lastRead.get(page.slug)));
  log(`  remjobs: ${pages.length} company pages, ${queue.length} new or changed to read`);

  let read = 0;
  let failed = 0;
  async function worker() {
    for (let page = queue.shift(); page; page = queue.shift()) {
      try {
        const { name, website: site, titles } = parseCompanyPage(await getText(page.url));
        const website = site ?? "";
        // A page with no name or no titles saves one empty row, to record when it was read (listings skip it).
        const rows = name && titles.length ? titles.map((title, i) => ({
          id: `remjobs-${page.slug}-${i}`, source: "remjobs" as const, companyKey: companyKey(name), companyName: name,
          companySlug: page.slug, atsHint: null, title, locationText: "", employmentType: null, postedAt: new Date(), website,
        })) : [{ id: `remjobs-${page.slug}-none`, source: "remjobs" as const, companyKey: "", companyName: name ?? "",
          companySlug: page.slug, atsHint: null, title: "", locationText: "", employmentType: null, postedAt: new Date(), website }];
        await prisma.$transaction([
          prisma.discoveryListing.deleteMany({ where: { source: "remjobs", companySlug: page.slug } }),
          prisma.discoveryListing.createMany({ data: rows }),
        ]);
        if (++read % 500 === 0) log(`  remjobs: read ${read} company pages`);
      } catch (error) {
        if (++failed <= 5) log(`  remjobs ${page.slug}: ${String((error as Error).message ?? error)}`);
        // Refused or failing a lot: stop and try again next time rather than push on.
        if (failed >= 50 && failed > read / 10) {
          log(`  remjobs: ${failed} pages failed, stopping for now`);
          queue.length = 0;
        }
      }
      await sleep(PAUSE_MS);
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, worker));
  log(`  remjobs: read ${read} company pages, ${failed} failed`);

  // The board search: each company once, then again after the search's own recheck time.
  const listed: ImportedJob[] = await loadListing("remjobs");
  const resolutions = await resolveCompanies(listed, log);
  const keys = new Set(listed.map((job) => companyKey(job.company)));
  const found = [...keys].filter((key) => resolutions[key]?.board).length;
  return { companies: keys.size, found };
}
