import { prisma } from "../db.ts";
import { boardOfLink, checkFoundBoards, DISCOVERABLE } from "./commoncrawl.ts";
import type { Ats } from "./companies.ts";
import { loadResolutions } from "./direct-boards.ts";
import { parseCompanyPage } from "./remjobs.ts";

/**
 * The website search: for companies whose own board the name search didn't find, look on the
 * company's own website. Its homepage and careers page often link to (or embed) its board on a
 * hiring system we read, under a name we couldn't guess, or on a system the name search doesn't try.
 *
 * Only the company's own site is read: its robots.txt is respected, and at most three pages a
 * company (homepage and up to two careers pages). Boards found are checked like any found board and
 * then read by imports. Companies are looked at again after RECHECK_DAYS, except dead ends: a site
 * that's down, keeps robots out or doesn't exist is not tried again unless its website changes.
 *
 * Today the companies come from remjobs, whose company pages give each one's website.
 */

const UA = "RemotejobsImporter/0.1";
const RECHECK_DAYS = 30;
/** Outcomes not worth another look: tried again only if the company's website changes. */
const DEAD_ENDS = new Set<string>(["unreachable", "robots", "no-website"]);

/**
 * Whether a company is due a look: never looked at, or due again (and not a dead end, unless its
 * website has changed since). `website` is what we know now; null when not read yet. Exported for tests.
 */
export function dueForLook(last: { outcome: string; website: string | null; checkedAt: Date; otherSystem?: string | null } | undefined, website: string | null, now = Date.now()) {
  if (!last) return true;
  // Its hiring system has got a reader since.
  if (last.outcome === "other-system" && (DISCOVERABLE as string[]).includes(last.otherSystem ?? "")) return true;
  if (DEAD_ENDS.has(last.outcome)) return website !== null && (website || null) !== last.website;
  return now - last.checkedAt.getTime() > RECHECK_DAYS * 86_400_000;
}
const WORKERS = 6;
/** remjobs pages read for a missing website: one at a time, this far apart. */
const REMJOBS_GAP_MS = 1200;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type Outcome = "board" | "other-system" | "job-data" | "careers-page" | "no-careers-page" | "robots" | "unreachable" | "no-website";

/**
 * Hiring systems we don't read yet: noted, to see which are worth a reader. No pattern may start with a
 * repeat like [a-z0-9-]+: on a page with a megabyte of unbroken text that froze the whole server.
 */
export const OTHER_SYSTEMS: [string, RegExp][] = [
  ["jazzhr", /[a-z0-9]\.applytojob\.com/i], ["icims", /\.icims\.com/i],
  ["jobvite", /jobs\.jobvite\.com\/[a-z0-9-]+/i], ["taleo", /\.taleo\.net/i], ["successfactors", /successfactors\.(com|eu)|jobs\.sap\.com/i],
  ["paylocity", /recruiting\.paylocity\.com/i], ["ukg", /recruiting\d*\.ultipro\.com|\.ukg\.net/i], ["adp", /workforcenow\.adp\.com|myjobs\.adp\.com/i],
  ["comeet", /comeet\.(com|co)\/jobs/i], ["homerun", /[a-z0-9]\.homerun\.co/i],
  ["join", /join\.com\/companies/i], ["freshteam", /[a-z0-9]\.freshteam\.com/i],
  ["dover", /app\.dover\.(io|com)\/apply/i], ["jobadder", /jobadder\.com/i], ["pageup", /pageuppeople\.com/i],
  ["eightfold", /\.eightfold\.ai/i], ["phenom", /phenompeople\.com/i],
  ["avature", /\.avature\.net/i], ["darwinbox", /darwinbox\.in/i], ["polymer", /jobs\.polymer\.co/i],
  ["recruitcrm", /recruitcrm\.io/i], ["manatal", /careers-page\.com/i],
];

export const CAREERS_LINK = /career|jobs?\b|join[- ]?us|hiring|work[- ]with[- ]us|vacanc|openings|positions|karriere|stellen|empleo|carreira|vagas/i;

// --- robots.txt --------------------------------------------------------------------------------

export type Rule = { allow: boolean; path: string };

/** The rules for us (or for every robot) in a robots.txt. Exported for tests. */
export function robotsRules(text: string, agent = UA): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const match = raw.replace(/#.*/, "").trim().match(/^(user-agent|disallow|allow)\s*:\s*(.*)$/i);
    if (!match) continue;
    const [, field, value] = match;
    if (/^user-agent$/i.test(field)) {
      if (!current || current.rules.length) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
    } else if (current && value) current.rules.push({ allow: /^allow$/i.test(field), path: value });
  }
  const name = agent.toLowerCase().split("/")[0];
  return (groups.find((g) => g.agents.some((a) => a && a !== "*" && name.includes(a))) ?? groups.find((g) => g.agents.includes("*")))?.rules ?? [];
}

function rulePattern(path: string) {
  const anchored = path.endsWith("$");
  const body = (anchored ? path.slice(0, -1) : path).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/** Whether a path may be read: the longest matching rule decides, Allow winning a tie. Exported for tests. */
export function robotsAllow(rules: Rule[], path: string) {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!rulePattern(rule.path).test(path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return !best || best.allow;
}

// --- reading a site ----------------------------------------------------------------------------

type Page = { url: string; html: string };

export async function getPage(url: string): Promise<Page | null> {
  const response = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) return null;
  const type = response.headers.get("content-type") ?? "";
  if (type && !/html|xml|text/i.test(type)) return null;
  return { url: response.url, html: (await response.text()).slice(0, 2_000_000) };
}

export async function robotsFor(origin: string) {
  try {
    const response = await fetch(`${origin}/robots.txt`, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(10_000) });
    // A missing robots.txt allows everything; one that refuses us is read as "keep out".
    if (response.status === 401 || response.status === 403) return [{ allow: false, path: "/" }];
    return response.ok ? robotsRules(await response.text()) : [];
  } catch {
    return [];
  }
}

/** Links on a page with their text, made absolute. Exported for tests. */
export function pageLinks(html: string, base: string) {
  const links: { url: string; text: string }[] = [];
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      links.push({ url: new URL(match[1], base).href, text: match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) });
    } catch {}
  }
  return links;
}

/**
 * The board a set of pages points to: every board link on them (links, embeds, scripts, iframes),
 * the one named most often winning. Exported for tests.
 */
export function boardOnPages(html: string[]): { ats: Ats; token: string } | null {
  const counts = new Map<string, { ats: Ats; token: string; n: number }>();
  for (const page of html) {
    for (const [url] of page.matchAll(/https?:\/\/[^\s"'<>)\\]+/gi)) {
      const bamboo = url.match(/^https?:\/\/([a-z0-9-]+)\.bamboohr\.com\/(js|careers|jobs)/i);
      const board = boardOfLink(url) ?? (bamboo && !/^(www|api|app|apps|resources|help)$/i.test(bamboo[1]) ? { ats: "bamboohr" as Ats, token: bamboo[1].toLowerCase() } : null);
      if (!board) continue;
      const key = `${board.ats}:${board.token}`;
      counts.set(key, { ...board, n: (counts.get(key)?.n ?? 0) + 1 });
    }
  }
  const best = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  return best ? { ats: best.ats, token: best.token } : null;
}

/** Jobs a page describes in schema.org JobPosting data (written for Google's job search). */
export const jobPostingCount = (html: string) =>
  [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].filter(([, json]) => /"@type"\s*:\s*"JobPosting"/.test(json)).length;

export type SiteResult = { outcome: Outcome; ats?: Ats; token?: string; careersUrl?: string; otherSystem?: string; jobPostings?: number };

/** Looks on one company's website for its board. */
export async function searchSite(website: string): Promise<SiteResult> {
  let origin: string;
  try {
    origin = new URL(website).origin;
  } catch {
    return { outcome: "no-website" };
  }
  const rules = await robotsFor(origin);
  if (!robotsAllow(rules, new URL(website).pathname || "/")) return { outcome: "robots" };
  const home = await getPage(website).catch(() => null);
  if (!home) return { outcome: "unreachable" };

  const homeOrigin = new URL(home.url).origin;
  const careerLinks = pageLinks(home.html, home.url).filter((link) => CAREERS_LINK.test(`${link.url} ${link.text}`));
  // Careers pages on the company's own site are read; links elsewhere are judged by their address.
  const own = [...new Set(careerLinks.map((link) => link.url).filter((url) => url.startsWith(homeOrigin) && url !== home.url))];
  if (!own.length) own.push(`${homeOrigin}/careers`, `${homeOrigin}/jobs`);
  const pages = [home];
  let careersUrl: string | undefined;
  for (const url of own.slice(0, 2)) {
    if (!robotsAllow(rules, new URL(url).pathname)) continue;
    const page = await getPage(url).catch(() => null);
    if (page) {
      pages.push(page);
      careersUrl ??= page.url;
    }
  }

  const texts = [careerLinks.map((link) => link.url).join(" "), ...pages.map((page) => `${page.url} ${page.html}`)];
  const board = boardOnPages(texts);
  if (board) return { outcome: "board", ...board, careersUrl: careersUrl ?? careerLinks[0]?.url };
  const other = OTHER_SYSTEMS.find(([, pattern]) => texts.some((text) => pattern.test(text)));
  if (other) return { outcome: "other-system", otherSystem: other[0], careersUrl };
  const jobPostings = pages.reduce((sum, page) => sum + jobPostingCount(page.html), 0);
  if (jobPostings) return { outcome: "job-data", jobPostings, careersUrl };
  return { outcome: careersUrl ? "careers-page" : "no-careers-page", careersUrl };
}

// --- the search --------------------------------------------------------------------------------

let remjobsTurn: Promise<unknown> = Promise.resolve();
/** A remjobs company's website, read from its page when we don't have it yet; saved on its listing. */
async function remjobsWebsite(slug: string) {
  const turn = remjobsTurn.then(() => sleep(REMJOBS_GAP_MS));
  remjobsTurn = turn;
  await turn;
  const response = await fetch(`https://www.remjobs.works/company/${slug}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} from remjobs`);
  const website = parseCompanyPage(await response.text()).website ?? "";
  // "" records that the page names no website.
  await prisma.discoveryListing.updateMany({ where: { source: "remjobs", companySlug: slug }, data: { website } });
  return website;
}

/**
 * Searches the websites of companies with no board found yet, then checks the boards found. Runs
 * for hours the first time (thousands of companies); after that only new companies and those
 * last looked at RECHECK_DAYS ago.
 */
export async function searchWebsites(log: (line: string) => void = () => {}) {
  const resolutions = await loadResolutions();
  const looked = new Map((await prisma.websiteSearch.findMany({ select: { companyKey: true, outcome: true, website: true, checkedAt: true, otherSystem: true } })).map((r) => [r.companyKey, r]));
  const listings = await prisma.discoveryListing.findMany({
    where: { source: "remjobs", title: { not: "" } },
    distinct: ["companySlug"],
    select: { companyKey: true, companyName: true, companySlug: true, website: true },
  });
  const queue = listings.filter((c) => c.companyKey && c.companySlug && !resolutions[c.companyKey]?.board && dueForLook(looked.get(c.companyKey), c.website));
  const deadEnds = [...looked.values()].filter((r) => DEAD_ENDS.has(r.outcome)).length;
  log(`  Website search: ${queue.length} companies without a board to look at (${deadEnds} dead ends skipped)`);

  const counts: Partial<Record<Outcome, number>> = {};
  let done = 0;
  let failed = 0;
  async function worker() {
    for (let company = queue.shift(); company; company = queue.shift()) {
      try {
        const website = company.website ?? (await remjobsWebsite(company.companySlug!));
        const result: SiteResult = website ? await searchSite(website) : { outcome: "no-website" };
        const row = {
          name: company.companyName, website: website || null, outcome: result.outcome, ats: result.ats ?? null, token: result.token ?? null,
          careersUrl: result.careersUrl ?? null, otherSystem: result.otherSystem ?? null, jobPostings: result.jobPostings ?? 0, checkedAt: new Date(),
        };
        await prisma.websiteSearch.upsert({ where: { companyKey: company.companyKey }, create: { companyKey: company.companyKey, ...row }, update: row });
        counts[result.outcome] = (counts[result.outcome] ?? 0) + 1;
      } catch (error) {
        // remjobs refusing us: stop for now rather than push on.
        if (++failed <= 5) log(`  Website search ${company.companyName}: ${String((error as Error).message ?? error).slice(0, 120)}`);
        if (failed >= 50 && failed > done / 10) {
          log(`  Website search: ${failed} failures, stopping for now`);
          queue.length = 0;
        }
      }
      if (++done % 250 === 0) log(`  Website search: ${done} looked at, ${counts.board ?? 0} boards found`);
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, worker));
  log(`  Website search: ${done} looked at: ${JSON.stringify(counts)}`);

  // Every board a website pointed to, also from earlier runs: checked ones are skipped until due.
  const boards = (await prisma.websiteSearch.findMany({ where: { outcome: "board" }, select: { ats: true, token: true, name: true } }))
    .flatMap((b) => (b.ats && b.token ? [{ ats: b.ats as Ats, token: b.token, name: b.name }] : []));
  const checked = await checkFoundBoards(boards, "website", {}, log);
  return { looked: done, ...counts, ...checked };
}

