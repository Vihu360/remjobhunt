import type { Salary } from "../jobs.ts";
import type { ImportedJob } from "./ats.ts";
import { decodeEntities, guessCategory, htmlToLines } from "./text.ts";

/**
 * Wellfound (formerly AngelList Talent) has no public API, but its pages are server-rendered
 * with their data embedded as JSON. We read the public remote listing (wellfound.com/remote,
 * allowed by its robots.txt) and, for companies with more remote jobs than that listing
 * shows, the company's own jobs page. Applying happens on Wellfound.
 */

const BASE = "https://wellfound.com";
const USER_AGENT = "RemotejobsImporter/0.1";
/** Wellfound answers 429 after a few hundred quick page loads, so the company pages go one at a time. */
const LISTING = { workers: 3, pauseMs: 300 };
const COMPANIES = { workers: 1, pauseMs: 1200 };
/** How many times in one import we wait out a 429 before leaving the rest for next time. */
const MAX_WAITS = 8;

export class Blocked extends Error {
  retryAfterMs: number | null;
  constructor(message: string, retryAfterMs: number | null) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}

async function getState(path: string): Promise<Record<string, any>> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(BASE + path, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, signal: AbortSignal.timeout(30_000) });
      if (response.status === 403 || response.status === 429) {
        const seconds = Number(response.headers.get("retry-after"));
        throw new Blocked(`${response.status} from ${BASE + path}: Wellfound is limiting requests`, seconds > 0 && seconds <= 600 ? seconds * 1000 : null);
      }
      if (response.ok) {
        const html = await response.text();
        const json = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
        const state = json && JSON.parse(json).props?.pageProps?.apolloState?.data;
        if (!state) throw new Error(`No job data in ${BASE + path}: the page layout may have changed`);
        return state;
      }
      if (response.status < 500 || attempt === 3) throw new Error(`${response.status} ${response.statusText} from ${BASE + path}`);
    } catch (error) {
      if (attempt === 3 || error instanceof Blocked || (error instanceof Error && /^(\d{3} |No job data)/.test(error.message))) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 3000));
  }
}

/**
 * Runs `task` over `items` with a few workers and a pause between requests.
 * When Wellfound limits requests, every worker waits, longer each time, then carries on;
 * after MAX_WAITS waits it stops and returns what's left. A page that fails otherwise is skipped.
 */
async function eachSlowly<T>(
  items: T[],
  task: (item: T) => Promise<void>,
  { workers, pauseMs }: { workers: number; pauseMs: number },
  log: (line: string) => void,
): Promise<{ blocked: Blocked | null; skipped: T[]; failed: T[] }> {
  const queue = [...items];
  const failed: T[] = [];
  let waits = 0;
  let resumeAt = 0;
  let blocked = null as Blocked | null;
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function worker() {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      if (blocked) {
        queue.unshift(item);
        return;
      }
      if (resumeAt > Date.now()) await sleep(resumeAt - Date.now());
      try {
        await task(item);
      } catch (error) {
        if (!(error instanceof Blocked)) {
          failed.push(item);
        } else if (++waits > MAX_WAITS) {
          blocked = error;
          queue.unshift(item);
          return;
        } else {
          queue.unshift(item);
          const wait = Math.max(error.retryAfterMs ?? 0, waits * 60_000);
          if (resumeAt < Date.now() + wait) {
            resumeAt = Date.now() + wait;
            log(`  Wellfound is limiting requests; waiting ${Math.round(wait / 1000)}s (${queue.length} pages left)`);
          }
        }
      }
      await sleep(pauseMs);
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  return { blocked, skipped: queue, failed };
}

const CURRENCIES: [string, string][] = [
  ["CA$", "CAD"], ["A$", "AUD"], ["R$", "BRL"], ["US$", "USD"], ["$", "USD"], ["€", "EUR"], ["£", "GBP"],
  ["₹", "INR"], ["zł", "PLN"], ["¥", "JPY"], ["CHF", "CHF"], ["kr", "SEK"], ["₦", "NGN"], ["₱", "PHP"],
];
/** Currency codes written as letters, as in "GBP 54,920". */
const CODES = new Set(["USD", "EUR", "GBP", "INR", "CAD", "AUD", "NZD", "CHF", "SEK", "NOK", "DKK", "PLN", "JPY", "SGD", "BRL", "MXN", "ZAR", "AED", "HKD", "IDR", "MYR", "PHP", "THB", "KES", "NGN", "CZK", "HUF", "RON", "ILS", "TRY"]);
const SCALE: Record<string, number> = { k: 1e3, K: 1e3, L: 1e5, M: 1e6 };

/** Reads pay like "$178k – $209k • 0.1% – 0.5%" or "₹10L – ₹20L". Equity and unknown currencies are left out. */
export function parsePay(text: unknown): Salary | null {
  if (typeof text !== "string") return null;
  // "(Grade 4)" and other notes in brackets aren't pay.
  const pay = text.split("•")[0].replace(/\([^)]*\)/g, " ").trim();
  // Pay given in several currencies ("EUR 70,726, INR 3,527,828, …") can't be one range.
  const codes = new Set(pay.match(/\b[A-Z]{3}\b/g)?.filter((code) => CODES.has(code)));
  if (codes.size > 1) return null;
  const currency = CURRENCIES.find(([symbol]) => pay.includes(symbol))?.[1] ?? [...codes][0];
  if (!currency || pay.includes("%")) return null;
  // A unit counts only as its own letter: the "M" of "Malaysia" isn't millions.
  const parts = [...pay.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(?:([kKLM])(?![A-Za-z]))?/g)].map(([, n, unit]) => ({ n: Number(n.replace(/,/g, "")), unit }));
  // "$75-85K": a unit written once applies to the small number before it too.
  const shared = parts.findLast((p) => p.unit)?.unit;
  const amounts = parts.map(({ n, unit }) => n * ((unit ?? (shared && n < 1000 ? shared : undefined)) ? SCALE[(unit ?? shared)!] : 1));
  if (!amounts.length || amounts.some((n) => !Number.isFinite(n) || n <= 0)) return null;
  const period: Salary["period"] = /\/\s*(hr|hour)|hourly/i.test(pay) ? "hour" : /\/\s*mo|month/i.test(pay) ? "month" : "year";
  const [min, max] = [Math.min(...amounts), Math.max(...amounts)];
  if (period === "year" && max < 1000) return null;
  // A range this wide, or this big, is a misread, not a salary.
  if (max > min * 5 || max >= 1e10) return null;
  return { min, max, currency, period };
}

const TYPES: Record<string, string> = { full: "Full-time", part: "Part-time", contract: "Contract", internship: "Internship", cofounder: "Cofounder" };

/** "AtsIntegration::Greenhouse::Listing" → "greenhouse" */
const atsName = (source: unknown) => (typeof source === "string" ? source.match(/AtsIntegration::(\w+)::/)?.[1]?.toLowerCase() ?? null : null);

function toJob(listing: any, company: string, companySlug: string): ImportedJob | null {
  if (!listing?.remote || listing.public === false || !listing.id || !listing.slug) return null;
  const title = decodeEntities(String(listing.title ?? "")).trim();
  if (!title) return null;
  const places = [...(listing.acceptedRemoteLocationNames ?? [])].filter(Boolean).join("; ");
  const time = Number(listing.liveStartAt) * 1000;
  return {
    id: `wellfound-${listing.id}`,
    title,
    company,
    source: "wellfound",
    category: guessCategory(title, String(listing.primaryRoleTitle ?? "")),
    type: TYPES[String(listing.jobType ?? "").split(/[-_]/)[0]] ?? null,
    salary: parsePay(listing.compensation),
    hiresIn: places.length > 140 ? `${places.slice(0, 139).trimEnd()}…` : places || "Remote",
    applyUrl: `${BASE}/jobs/${encodeURIComponent(listing.id)}-${encodeURIComponent(listing.slug)}`,
    postedAt: new Date(Number.isFinite(time) && time > 0 ? time : Date.now()).toISOString(),
    teamZone: null,
    coreHours: null,
    // Filled in from the job's own page the first time someone opens it.
    description: [],
    via: { companySlug, ats: atsName(listing.atsSource) },
  };
}

export interface WellfoundResult {
  jobs: ImportedJob[];
  /** Companies whose full job list couldn't be read: only the listing's jobs were kept for them. */
  partial: string[];
  note?: string;
}

/** Reads every remote job on Wellfound. Throws if the remote listing itself can't be read. */
export async function fetchWellfound(log: (line: string) => void = () => {}): Promise<WellfoundResult> {
  const jobs = new Map<string, ImportedJob>();
  const needsFullList = new Map<string, string>(); // slug → company name

  function readListing(state: Record<string, any>) {
    for (const startup of Object.values(state)) {
      if (startup?.__typename !== "StartupResult") continue;
      const name = String(startup.name ?? "").trim();
      const listings = (startup.highlightedJobListings ?? []).map((ref: any) => state[ref.__ref]);
      for (const job of listings.map((l: any) => toJob(l, name, String(startup.slug ?? "")))) if (job) jobs.set(job.id, job);
      // The listing shows at most three jobs a company.
      if (listings.length >= 3 && startup.slug) needsFullList.set(String(startup.slug), name);
    }
  }

  const first = await getState("/remote");
  const resultsKey = Object.keys(first.ROOT_QUERY?.talent ?? {}).find((k) => k.startsWith("seoLandingPageJobSearchResults"));
  const pageCount = Number(first.ROOT_QUERY.talent[resultsKey ?? ""]?.pageCount);
  if (!resultsKey || !Number.isInteger(pageCount) || pageCount < 1) throw new Error("Couldn't find the page count on wellfound.com/remote: the page layout may have changed");
  readListing(first);

  const pages = Array.from({ length: pageCount - 1 }, (_, i) => i + 2);
  const listing = await eachSlowly(pages, async (page) => readListing(await getState(`/remote?page=${page}`)), LISTING, log);
  if (listing.blocked) throw listing.blocked;
  // Missing listing pages would drop their jobs, so the import keeps last time's jobs instead.
  if (listing.failed.length > pages.length / 10) throw new Error(`${listing.failed.length} of ${pageCount} listing pages failed to load`);
  log(`  Wellfound: ${jobs.size} jobs on ${pageCount} listing pages, reading ${needsFullList.size} companies' own pages`);

  async function readCompany(slug: string) {
    const name = needsFullList.get(slug)!;
    let pagesLeft = 1;
    for (let page = 1; page <= pagesLeft; page++) {
      const state = await getState(`/company/${encodeURIComponent(slug)}/jobs${page > 1 ? `?page=${page}` : ""}`);
      const startup = Object.values(state).find((v: any) => v?.__typename === "Startup" && v.slug === slug) as any;
      if (!startup) return;
      const connection = Object.entries(startup).find(([k]) => k.startsWith('jobListingsConnection({"after"'))?.[1] as any;
      pagesLeft = Math.min(Number(connection?.totalPageCount) || 1, 25);
      for (const listing of Object.values(state)) {
        if (listing?.__typename === "JobListing" && listing.startup?.__ref === `Startup:${startup.id}`) {
          const job = toJob(listing, name, slug);
          if (job) jobs.set(job.id, job);
        }
      }
    }
  }

  const companies = await eachSlowly([...needsFullList.keys()], readCompany, COMPANIES, log);
  const partial = [...companies.skipped, ...companies.failed].map((slug) => needsFullList.get(slug)!);
  return {
    jobs: [...jobs.values()],
    partial,
    note: partial.length
      ? `${partial.length} companies' own pages weren't read${companies.blocked ? ` (${companies.blocked.message})` : ""}; they keep the listing's jobs and last time's`
      : undefined,
  };
}

/** The full description from a job's Wellfound page (its schema.org JobPosting data). */
export async function fetchWellfoundDescription(applyUrl: string): Promise<string[]> {
  if (!applyUrl.startsWith(`${BASE}/jobs/`)) return [];
  const response = await fetch(applyUrl, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, signal: AbortSignal.timeout(15_000) });
  // Throw rather than return nothing, so a refused request is tried again next time.
  if (!response.ok) throw new Error(`${response.status} from ${applyUrl}`);
  const html = await response.text();
  for (const [, json] of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(json);
      if (data?.["@type"] === "JobPosting" && typeof data.description === "string") return htmlToLines(data.description);
    } catch {
      // Not the block we want.
    }
  }
  return [];
}
