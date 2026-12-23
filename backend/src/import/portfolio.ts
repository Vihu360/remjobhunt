import { prisma } from "../db.ts";
import { boardOfLink, checkFoundBoards } from "./commoncrawl.ts";
import { decodeEntities } from "./text.ts";

/**
 * Investors' portfolio job boards: each lists the jobs of the startups the firm has funded, many
 * of them small companies whose jobs are on no big job site. These boards run on Getro.
 *
 * They're read only to find each startup's own board: every job links to the company's own apply
 * page, which names its hiring system. We read the board's sitemaps (its robots.txt allows them),
 * then one job page per company, at most once a second per board (its Crawl-delay), and once a
 * company is known only again after RECHECK_DAYS. Getro's API host is closed to robots: not used.
 * Boards on Consider (a16z, Sequoia, Lightspeed, Peak XV, Kleiner Perkins) need a browser's
 * CSRF token for their job search, so they aren't read.
 */

/** Getro boards, found by checking investors' jobs./careers. hosts for Getro's sitemaps. */
export const PORTFOLIO_SITES = [
  "jobs.accel.com", "jobs.generalcatalyst.com", "jobs.khoslaventures.com", "jobs.insightpartners.com",
  "jobs.techstars.com", "jobs.thrivecap.com", "jobs.luxcapital.com", "jobs.8vc.com", "jobs.battery.com",
  "jobs.hvcapital.com", "jobs.dcvc.com", "jobs.craftventures.com", "jobs.menlovc.com",
  "jobs.variant.fund", "jobs.dawncapital.com", "jobs.pointnine.com", "careers.atomico.com",
];

const UA = "RemotejobsImporter/0.1";
const RECHECK_DAYS = 30;
const PAUSE_MS = 1100;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getText(url: string) {
  const response = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.text();
}

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodeEntities(m[1]).trim());

/**
 * Each company's newest job pages on a board, newest first, from its job sitemaps: the highest job
 * id is the newest. Sitemaps lag, so a few are kept in case the newest is gone. Exported for tests.
 */
export function newestJobs(urls: string[], keep = 3): Map<string, string[]> {
  const byCompany = new Map<string, { id: number; url: string }[]>();
  for (const url of urls) {
    const match = url.match(/\/companies\/([^/]+)\/jobs\/(\d+)/);
    if (!match) continue;
    const [, slug, id] = match;
    byCompany.set(slug, [...(byCompany.get(slug) ?? []), { id: Number(id), url }]);
  }
  return new Map([...byCompany].map(([slug, jobs]) => [slug, jobs.sort((a, b) => b.id - a.id).slice(0, keep).map((j) => j.url)]));
}

/** A Getro job page's apply link and company, from its embedded page data. Exported for tests. */
export function jobPageCompany(html: string): { name: string | null; website: string | null; applyUrl: string | null } {
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!data) return { name: null, website: null, applyUrl: null };
  const job = JSON.parse(data)?.props?.pageProps?.initialState?.jobs?.currentJob;
  // Jobs posted on the board itself carry the apply link in applicationPath; jobs copied from the
  // company's careers page carry the original posting in url.
  const links = [job?.applicationPath, job?.url].filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u));
  const apply = links.find((u) => !/\/companies\/[^/]+\/jobs\/\d+/.test(u)) ?? null;
  const domain = typeof job?.organization?.domain === "string" && job.organization.domain ? `https://${job.organization.domain}` : null;
  return { name: job?.organization?.name?.trim() || null, website: domain, applyUrl: apply };
}

/** Reads one portfolio board: companies due a look get their newest job page read. */
async function readSite(site: string, log: (line: string) => void) {
  // Large boards split their sitemap into files; smaller ones list every page in the first.
  const urls = locs(await getText(`https://${site}/sitemap.xml`));
  for (const sitemap of urls.filter((url) => /sitemap_jobs\d*\.xml$/.test(url))) {
    urls.push(...locs(await getText(sitemap)));
    await sleep(PAUSE_MS);
  }
  const newest = newestJobs(urls);
  const since = new Date(Date.now() - RECHECK_DAYS * 86_400_000);
  const fresh = new Set((await prisma.portfolioCompany.findMany({ where: { site, checkedAt: { gt: since } }, select: { slug: true } })).map((c) => c.slug));
  const due = [...newest].filter(([slug]) => !fresh.has(slug));
  log(`  ${site}: ${newest.size} companies with jobs, ${due.length} to look at`);
  let failed = 0;
  for (const [slug, urls] of due) {
    try {
      // Sitemaps lag behind: a job taken down answers 404, so the company's next newest is tried.
      let page: string | null = null;
      for (const url of urls) {
        const response = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
        if (response.ok) {
          page = await response.text();
          break;
        }
        if (response.status !== 404 && response.status !== 410) throw new Error(`${response.status} from ${url}`);
        await sleep(PAUSE_MS);
      }
      if (!page) {
        await sleep(PAUSE_MS);
        continue;
      }
      const { name, website, applyUrl } = jobPageCompany(page);
      const board = applyUrl ? boardOfLink(applyUrl) : null;
      const data = { name, website, applyUrl, ats: board?.ats ?? null, token: board?.token ?? null, checkedAt: new Date() };
      await prisma.portfolioCompany.upsert({ where: { site_slug: { site, slug } }, create: { site, slug, ...data }, update: data });
    } catch (error) {
      // Tried again next time: no row is saved.
      if (++failed <= 3) log(`  ${site}/${slug}: ${String((error as Error).message ?? error)}`);
      if (failed >= 25) {
        log(`  ${site}: ${failed} pages failed, stopping this board for now`);
        break;
      }
    }
    await sleep(PAUSE_MS);
  }
}

/**
 * Reads every portfolio board (all at once, each at its own pace), then checks the hiring-system
 * boards their companies use. Boards with jobs are read by every import, as found via "portfolio".
 */
export async function discoverPortfolio(log: (line: string) => void = () => {}) {
  await Promise.all(PORTFOLIO_SITES.map((site) =>
    readSite(site, log).catch((error) => log(`  ${site} failed: ${String((error as Error).message ?? error)}`))));
  // Companies seen before we could read their hiring system: their saved apply link now names a board.
  for (const c of await prisma.portfolioCompany.findMany({ where: { ats: null, applyUrl: { not: null } } })) {
    const board = boardOfLink(c.applyUrl!);
    if (board) await prisma.portfolioCompany.update({ where: { site_slug: { site: c.site, slug: c.slug } }, data: board });
  }
  const companies = await prisma.portfolioCompany.findMany({ where: { ats: { not: null }, token: { not: null } }, select: { ats: true, token: true, name: true } });
  const total = await prisma.portfolioCompany.count();
  log(`  Portfolio boards: ${total} companies known, ${companies.length} on a hiring system we read`);
  return checkFoundBoards(companies.map((c) => ({ ats: c.ats!, token: c.token!, name: c.name })), "portfolio", {}, log);
}
