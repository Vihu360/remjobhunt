import { prisma } from "../db.ts";
import { Prisma } from "../generated/prisma/client.ts";
import { SHOWN_SQL } from "../jobs.ts";
import { websiteOf } from "./about.ts";
import { HIRING_SYSTEM_LINK } from "./save.ts";
import { decodeEntities } from "./text.ts";
import { pageLinks, robotsAllow, robotsFor, type Rule } from "./site-pages.ts";
import { CAREERS_LINK, getPage } from "./website-boards.ts";

/**
 * Jobs' pages on their companies' own websites, for jobs whose board only gives a link on the hiring
 * system. The company's careers pages and sitemap are read, and a link there is a job's when it holds
 * the job's id on its board: titles aren't matched, so nobody is sent to another job. What's found is
 * saved in jobs.company_apply_url, which the site shows before apply_url.
 */

/** A company with links on its site is read again after a day, for its new jobs; one without, after a month. */
const RECHECK_FOUND = "1 day";
const RECHECK_NONE = "30 days";
const MAX_PAGES = 5;
const MAX_SITEMAPS = 3;
const WORKERS = 8;

const hiringSystem = new RegExp(HIRING_SYSTEM_LINK, "i");
const namesHiringSystem = /greenhouse\.io|ashbyhq\.com|lever\.co|myworkdayjobs\.com|workable\.com|smartrecruiters\.com|bamboohr\.com/i;
const bareHost = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");
const onSite = (url: string, hosts: Iterable<string>) => {
  const host = bareHost(url);
  return [...hosts].some((h) => host === h || host.endsWith(`.${h}`));
};

/** Ids long enough not to turn up in an address by chance: seven digits, or six characters with a digit and a letter. */
const distinct = (id: string) => /^\d{7,}$/.test(id) || (/^[a-z0-9]{6,}$/.test(id) && /\d/.test(id) && /[a-z]/.test(id)) || UUID.test(id);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The jobs that links on a company's site are for, by job id; the shortest link when there are several. Exported for tests. */
export function linksForJobs(urls: string[], ids: string[], hosts: Iterable<string>) {
  const wanted = new Map(ids.map((id) => [id.toLowerCase(), id] as const).filter(([id]) => distinct(id)));
  const found = new Map<string, string>();
  const sites = [...hosts];
  for (const raw of urls) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    if (url.protocol === "http:") url.protocol = "https:";
    if (url.protocol !== "https:" || !onSite(url.href, sites) || hiringSystem.test(url.href)) continue;
    const rest = `${url.pathname}${url.search}`.toLowerCase();
    // A redirect or share link that only wraps the hiring system's address.
    if (namesHiringSystem.test(rest)) continue;
    for (const name of [...url.searchParams.keys()]) if (/^utm_/i.test(name)) url.searchParams.delete(name);
    url.hash = "";
    const parts = [...(rest.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g) ?? []), ...rest.split(/[^a-z0-9]+/)];
    const matched = new Set(parts.flatMap((part) => wanted.get(part) ?? []));
    // A link naming several jobs is a list, not a job.
    if (matched.size !== 1) continue;
    const [id] = matched;
    const before = found.get(id);
    if (!before || url.href.length < before.length) found.set(id, url.href);
  }
  return found;
}

/** The addresses in a sitemap, or in a sitemap index. Exported for tests. */
export const sitemapUrls = (xml: string) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/gi)].map((m) => decodeEntities(m[1]));

/** Pages listing all jobs before pages about working there. */
const LISTS_JOBS = /open|position|vacanc|all[- ]?jobs|jobs?\b|roles/i;

/**
 * Reads a company's site for its jobs' pages. Null when none of it could be read, which says nothing
 * about links found before.
 */
export async function findOwnLinks(starts: string[], ids: string[]): Promise<Map<string, string> | null> {
  const hosts = new Set(starts.map(bareHost));
  const rules = new Map<string, Promise<Rule[]>>();
  const read = async (url: string) => {
    const { origin, pathname } = new URL(url);
    if (!rules.has(origin)) rules.set(origin, robotsFor(origin));
    if (!robotsAllow(await rules.get(origin)!, pathname)) return null;
    return getPage(url).catch(() => null);
  };

  const queue = [...starts];
  const seen = new Set<string>();
  const found = new Map<string, string>();
  const add = (urls: string[]) => {
    for (const [id, url] of linksForJobs(urls, ids, hosts)) if (!found.has(id)) found.set(id, url);
  };
  let pages = 0;
  for (let url = queue.shift(); url && seen.size < MAX_PAGES; url = queue.shift()) {
    if (seen.has(url)) continue;
    seen.add(url);
    const page = await read(url);
    // Careers sites on a hiring system give nothing new.
    if (!page || !websiteOf(page.url)) continue;
    pages++;
    hosts.add(bareHost(page.url)); // Where the company's own page led: padlet.com/jobs is padlet.jobs.
    const links = pageLinks(page.html, page.url).map((l) => ({ ...l, url: decodeEntities(l.url) }));
    add(links.map((l) => l.url));
    if (found.size === ids.length) return found;
    const next = links.filter((l) => /^https?:/.test(l.url) && onSite(l.url, hosts) && CAREERS_LINK.test(`${new URL(l.url).pathname} ${l.text}`));
    next.sort((a, b) => Number(LISTS_JOBS.test(`${new URL(b.url).pathname} ${b.text}`)) - Number(LISTS_JOBS.test(`${new URL(a.url).pathname} ${a.text}`)));
    // Once jobs' own pages turn up, more of them isn't worth reading.
    if (!found.size) queue.unshift(...next.map((l) => l.url).slice(0, MAX_PAGES));
  }
  if (!pages) return null;

  // Careers pages drawn by scripts have no links to read, but their sitemap often lists each job.
  if (found.size < ids.length) {
    const sitemaps = [...new Set([...hosts].map((h) => `https://${h}/sitemap.xml`))].slice(0, 2);
    for (const address of sitemaps) {
      const xml = await read(address);
      if (!xml) continue;
      const urls = sitemapUrls(xml.html);
      add(urls);
      const children = urls.filter((u) => /\.xml(\?|$)/i.test(u) && /job|career|position|opening|role|vacanc/i.test(u)).slice(0, MAX_SITEMAPS);
      for (const child of children) if (URL.canParse(child) && onSite(child, hosts)) add(sitemapUrls((await read(child))?.html ?? ""));
    }
  }

  // One is opened: a site whose job pages are gone, or lead back to the hiring system, has none to offer.
  const [sample] = found.values();
  if (sample) {
    const response = await fetch(sample, { headers: { "user-agent": "RemotejobsImporter/0.1" }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
    await response?.body?.cancel().catch(() => {});
    if (!response) return null;
    if (response.status === 404 || response.status === 410 || hiringSystem.test(response.url)) return new Map();
  }
  return found;
}

/** Companies due a look: with a website, and a job on the site that applies on a hiring system. */
const DUE = Prisma.sql`
  (c.website_url IS NOT NULL OR c.careers_url IS NOT NULL)
  AND EXISTS (SELECT 1 FROM jobs j WHERE j.company_id = c.id AND ${SHOWN_SQL} AND j.apply_url ~* ${HIRING_SYSTEM_LINK}::text)
  AND (c.job_links_checked_at IS NULL
    OR c.job_links_checked_at < now() - ${RECHECK_NONE}::interval
    OR (c.job_links_checked_at < now() - ${RECHECK_FOUND}::interval
      AND EXISTS (SELECT 1 FROM jobs j WHERE j.company_id = c.id AND j.company_apply_url IS NOT NULL)))`;

export async function ownLinksLeft() {
  const [row] = await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM companies c WHERE ${DUE}`;
  return row.n;
}

/** Saves what a company's site has now: links found are set, and ones no longer there are cleared, so their jobs go back to apply_url. */
export async function saveOwnLinks(companyId: bigint, found: Map<string, string> | null) {
  const links = JSON.stringify([...(found ?? [])].map(([external_id, url]) => ({ external_id, url })));
  await prisma.$transaction([
    ...(found ? [prisma.$executeRaw`
      UPDATE jobs SET company_apply_url = want.url
      FROM (SELECT j.id, l.url FROM jobs j
        LEFT JOIN jsonb_to_recordset(${links}::jsonb) AS l(external_id text, url text) ON l.external_id = j.external_id
        WHERE j.company_id = ${companyId} AND j.closed_at IS NULL) AS want
      WHERE jobs.id = want.id AND jobs.company_apply_url IS DISTINCT FROM want.url`] : []),
    prisma.$executeRaw`UPDATE companies SET job_links_checked_at = now() WHERE id = ${companyId}`,
  ]);
}

/**
 * Looks for the jobs' own pages of up to `limit` companies, for at most `budgetMs`; the rest are
 * looked at in the next run. Returns how many companies had some.
 */
export async function fillOwnLinks(limit = 500, log: (line: string) => void = () => {}, budgetMs = 5 * 60_000) {
  const deadline = Date.now() + budgetMs;
  const queue = await prisma.$queryRaw<{ id: bigint; website_url: string | null; careers_url: string | null }[]>`
    SELECT c.id, c.website_url, c.careers_url FROM companies c WHERE ${DUE}
    ORDER BY c.job_links_checked_at NULLS FIRST, c.id LIMIT ${limit}`;
  let looked = 0, companies = 0, links = 0;
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let company = queue.shift(); company && Date.now() < deadline; company = queue.shift()) {
      const starts = [company.careers_url, company.website_url].filter((url): url is string => Boolean(url && websiteOf(url)));
      const jobs = await prisma.job.findMany({ where: { companyId: company.id, closedAt: null }, select: { externalId: true, applyUrl: true } });
      const ids = jobs.filter((job) => hiringSystem.test(job.applyUrl)).map((job) => job.externalId);
      const found = starts.length ? await findOwnLinks(starts, ids).catch(() => null) : null;
      await saveOwnLinks(company.id, found);
      looked++;
      if (found?.size) companies++;
      links += found?.size ?? 0;
    }
  }));
  if (looked) log(`  Apply links: ${links} jobs' own pages found, at ${companies} of ${looked} companies looked at`);
  return companies;
}
