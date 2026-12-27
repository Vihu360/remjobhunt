import { prisma } from "../db.ts";
import { NOT_A_JOB, readBoard } from "./ats.ts";
import { getJson, greenhouseJson } from "./http.ts";
import { oracleName, oraclePage, paylocityPage, workableJson, workdayJson, workdayName, zohoHost, workdayParts } from "./readers.ts";
import type { Ats } from "./companies.ts";
import { decodeEntities } from "./text.ts";

/**
 * Finds companies' boards on a hiring system from Common Crawl, a free public index of the web's
 * pages: every crawled careers page on the system's domain names a board. Each board is then
 * checked once (one request) for jobs, and those with some are read by every import. A board's
 * jobs still link to the company's own application page.
 */

const INDEX = "https://index.commoncrawl.org";
const UA = "RemotejobsImporter/0.1";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Source {
  /** The Common Crawl queries for the system's pages. */
  queries: string[];
  /** The board in a crawled page's URL, if it's a careers page. */
  token: (url: string) => string | null;
  /** How many posts the board lists and how many are jobs the site shows, plus the company's name when there are some. */
  check: (token: string) => Promise<{ jobs: number; wanted: number; companyName: string | null }>;
}

/** Subdomains of bamboohr.com that are BambooHR's own sites, not a company's. */
const BAMBOO_OWN = new Set(["www", "api", "app", "apps", "help", "partners", "marketplace", "status", "blog", "developers", "documentation", "login", "go", "info", "resources", "community", "support", "careers"]);

const SOURCES: Partial<Record<Ats, Source>> = {
  bamboohr: {
    queries: ["*.bamboohr.com"],
    token(url) {
      const match = url.match(/^https?:\/\/([a-z0-9-]+)\.bamboohr\.com(\/[^?#]*)?/i);
      if (!match || !/^\/(careers|jobs)\b/i.test(match[2] ?? "")) return null;
      const token = match[1].toLowerCase();
      return BAMBOO_OWN.has(token) ? null : token;
    },
    async check(token) {
      const host = `https://${token}.bamboohr.com`;
      const list = ((await getJson(`${host}/careers/list`)) as { result?: any[] }).result ?? [];
      const wanted = list.filter((job) => !NOT_A_JOB.test(String(job.jobOpeningName ?? ""))).length;
      return { jobs: list.length, wanted, companyName: wanted ? await bambooName(host) : null };
    },
  },
  greenhouse: {
    // EU boards (boards.eu.greenhouse.io) have their own API host, not read yet.
    queries: ["boards.greenhouse.io/*", "job-boards.greenhouse.io/*"],
    token(url) {
      const embedded = url.match(/greenhouse\.io\/embed\/job_board(?:\/js)?\?(?:.*&)?for=([a-z0-9_-]+)/i);
      if (embedded) return embedded[1].toLowerCase();
      const match = url.match(/^https?:\/\/(?:job-)?boards\.greenhouse\.io\/([a-z0-9_-]+)(?:[/?#]|$)/i);
      return match && !GREENHOUSE_OWN.has(match[1].toLowerCase()) ? match[1].toLowerCase() : null;
    },
    check: (token) => checkByReading("greenhouse", token, async () =>
      String(((await greenhouseJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}`)) as { name?: string }).name ?? "").trim() || null),
  },
  lever: {
    // EU boards (jobs.eu.lever.co) have their own API host, not read yet.
    queries: ["jobs.lever.co/*"],
    token(url) {
      const match = url.match(/^https?:\/\/jobs\.lever\.co\/([a-z0-9_.-]+)(?:[/?#]|$)/i);
      return match ? match[1].toLowerCase() : null;
    },
    check: (token) => checkByReading("lever", token, () => pageTitle(`https://jobs.lever.co/${encodeURIComponent(token)}`)),
  },
  ashby: {
    queries: ["jobs.ashbyhq.com/*"],
    token(url) {
      const match = url.match(/^https?:\/\/jobs\.ashbyhq\.com\/([^/?#]+)/i);
      if (!match) return null;
      const token = decodeURIComponent(match[1]).trim().toLowerCase();
      return token && !/^(api|embed|static)$/.test(token) && !token.includes(".") ? token : null;
    },
    check: (token) => checkByReading("ashby", token, async () =>
      (await pageTitle(`https://jobs.ashbyhq.com/${encodeURIComponent(token)}`))?.replace(/\s+jobs$/i, "").trim() || null),
  },
};

/** A company board as a subdomain of `domain`, leaving out the system's own sites. */
function subdomainOf(url: string, domain: string, own: string[]) {
  const match = url.match(new RegExp(`^https?://([a-z0-9-]+)\\.${domain.replace(/\./g, "\\.")}(?:[/:?#]|$)`, "i"));
  const token = match?.[1].toLowerCase();
  return token && !own.includes(token) ? token : null;
}
const SYSTEM_SITES = ["www", "app", "api", "help", "support", "status", "blog", "docs", "developer", "developers", "assets", "assets-cdn", "cdn", "static", "marketing", "partners", "careers", "jobs", "login", "mail"];

Object.assign(SOURCES, {
  workday: {
    queries: ["*.myworkdayjobs.com"],
    token(url: string) {
      const match = url.match(/^https?:\/\/([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[a-z]{2}\/)?([a-z0-9_-]+)/i);
      return match && !/^(wday|job|jobs)$/i.test(match[3]) ? `${match[1].toLowerCase()}.${match[2].toLowerCase()}/${match[3]}` : null;
    },
    check: (token: string) => checkByCount(async () => {
      const { host, tenant, site } = workdayParts(token);
      return (await workdayJson(`${host}/wday/cxs/${tenant}/${site}/jobs`, { appliedFacets: {}, limit: 1, offset: 0, searchText: "" }) as { total?: number }).total;
    }, () => workdayName(token)),
  },
  workable: {
    queries: ["apply.workable.com/*"],
    token(url: string) {
      const match = url.match(/^https?:\/\/apply\.workable\.com\/([a-z0-9-]+)(?:[/?#]|$)/i);
      return match && !/^(j|api|careers|static|assets|login)$/i.test(match[1]) ? match[1].toLowerCase() : null;
    },
    check: (token: string) => checkByReading("workable", token, async () =>
      String(((await workableJson(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(token)}`)) as { name?: string }).name ?? "").trim() || null),
  },
  smartrecruiters: {
    queries: ["jobs.smartrecruiters.com/*", "careers.smartrecruiters.com/*"],
    token(url: string) {
      const match = url.match(/^https?:\/\/(?:jobs|careers)\.smartrecruiters\.com\/([a-z0-9_-]+)(?:[/?#]|$)/i);
      return match && !/^(oneclick-ui|sr-jobs|api|static|assets|ni|search)$/i.test(match[1]) ? match[1].toLowerCase() : null;
    },
    async check(token: string) {
      const list = (await getJson(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings?limit=1`)) as any;
      return checkByCount(async () => list.totalFound, async () => String(list.content?.[0]?.company?.name ?? "").trim() || null);
    },
  },
  personio: {
    queries: ["*.jobs.personio.de", "*.jobs.personio.com"],
    token: (url: string) => subdomainOf(url, "jobs.personio.de", SYSTEM_SITES) ?? subdomainOf(url, "jobs.personio.com", SYSTEM_SITES),
    check: (token: string) => checkByReading("personio", token, async () => null),
  },
  recruitee: {
    queries: ["*.recruitee.com"],
    token: (url: string) => subdomainOf(url, "recruitee.com", SYSTEM_SITES),
    check: (token: string) => checkByReading("recruitee", token, async () => null),
  },
  breezy: {
    queries: ["*.breezy.hr"],
    token: (url: string) => subdomainOf(url, "breezy.hr", [...SYSTEM_SITES, "attract"]),
    check: (token: string) => checkByReading("breezy", token, async () => null),
  },
  rippling: {
    queries: ["ats.rippling.com/*"],
    token(url: string) {
      const match = url.match(/^https?:\/\/ats\.rippling\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([a-z0-9-]+)(?:\/jobs)?(?:[/?#]|$)/);
      return match && !/^(internal|api|static|assets|jobs|en-us)$/i.test(match[1]) ? match[1].toLowerCase() : null;
    },
    // The company's name comes with each job's details.
    check: (token: string) => checkByReading("rippling", token, async () => null),
  },
  gem: {
    queries: ["jobs.gem.com/*"],
    token(url: string) {
      const match = url.match(/^https?:\/\/jobs\.gem\.com\/([a-z0-9-]+)(?:[/?#]|$)/i);
      return match && !/^(api|static|assets|_next)$/i.test(match[1]) ? match[1].toLowerCase() : null;
    },
    check: (token: string) => checkByReading("gem", token, async () =>
      (await pageTitle(`https://jobs.gem.com/${token}`))?.replace(/\s*[|–-]\s*(jobs|careers).*$/i, "").replace(/^(jobs|careers) at\s+/i, "").trim() || null),
  },
  teamtailor: {
    queries: ["*.teamtailor.com"],
    token(url: string) {
      // "acme", or "acme.na" for a company on a regional server.
      const match = url.match(/^https?:\/\/([a-z0-9-]+(?:\.[a-z]{2,3})?)\.teamtailor\.com(?:[/:?#]|$)/i);
      const token = match?.[1].toLowerCase();
      return token && !SYSTEM_SITES.includes(token.split(".")[0]) ? token : null;
    },
    check: (token: string) => checkByReading("teamtailor", token, async () => null),
  },
  pinpoint: {
    queries: ["*.pinpointhq.com"],
    token: (url: string) => subdomainOf(url, "pinpointhq.com", SYSTEM_SITES),
    check: (token: string) => checkByCount(
      async () => ((await getJson(`https://${encodeURIComponent(token)}.pinpointhq.com/postings.json`)) as { data?: any[] }).data?.length,
      async () => (await pageTitle(`https://${encodeURIComponent(token)}.pinpointhq.com/`))?.match(/^(?:jobs|careers) at (.+?)(?:\s*\|.*)?$/i)?.[1].trim() || null),
  },
  oracle: {
    queries: ["*.oraclecloud.com"],
    token(url: string) {
      const match = url.match(/^https?:\/\/([a-z0-9-]+\.fa(?:\.[a-z0-9-]+)*)\.oraclecloud\.com\/hcmUI\/CandidateExperience\/(?:[a-z-]+\/)?sites?\/([a-z0-9_-]+)/i);
      return match ? `${match[1].toLowerCase()}/${match[2]}` : null;
    },
    check: (token: string) => checkByCount(async () => (await oraclePage(token, 1)).total, () => oracleName(token)),
  },
  keka: {
    queries: ["*.keka.com"],
    token(url: string) {
      const match = url.match(/^https?:\/\/([a-z0-9-]+)\.keka\.com\/careers\b/i);
      const token = match?.[1].toLowerCase();
      return token && !SYSTEM_SITES.includes(token) ? token : null;
    },
    check: (token: string) => checkByReading("keka", token, async () => null),
  },
  zoho: {
    queries: ["*.zohorecruit.com", "*.zohorecruit.in", "*.zohorecruit.eu"],
    token(url: string) {
      const match = url.match(/^https?:\/\/([a-z0-9-]+)\.zohorecruit\.(com|in|eu)(?:[/:?#]|$)/i);
      const token = match?.[1].toLowerCase();
      return token && ![...SYSTEM_SITES, "recruit"].includes(token) ? `${token}.${match![2].toLowerCase()}` : null;
    },
    check: (token: string) => checkByReading("zoho", token, async () =>
      (await pageTitle(`${zohoHost(token)}/jobs/Careers`))?.match(/^(?:jobs|careers) at (.+)$/i)?.[1].trim() || null),
  },
  hibob: {
    // Found only through companies' own websites: its pages don't say whose they are, so a crawled one would have no name.
    queries: [],
    token: (url: string) => url.match(/^https?:\/\/([a-z0-9-]+)\.careers\.hibob\.com(?:[/:?#]|$)/i)?.[1].toLowerCase() ?? null,
    check: (token: string) => checkByReading("hibob", token, async () => null),
  },
  jazzhr: {
    // Found only through companies' own websites: most of its 7,000 companies post nothing we'd show.
    queries: [],
    token: (url: string) => subdomainOf(url, "applytojob.com", SYSTEM_SITES),
    check: (token: string) => checkByReading("jazzhr", token, async () => null),
  },
  paylocity: {
    // Found only through companies' own websites and apply links: most of its companies are local employers.
    queries: [],
    token: (url: string) => url.match(/^https?:\/\/recruiting\.paylocity\.com\/recruiting\/jobs\/(?:all|list|details\/\d+)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:[/?#]|$)/i)?.[1].toLowerCase() ?? null,
    async check(token: string) {
      const { name, posts } = await paylocityPage(token);
      return checkByCount(async () => posts.length, async () => name);
    },
  },
} satisfies Partial<Record<Ats, Source>>);

/** Paths on boards.greenhouse.io that aren't a company's board. */
const GREENHOUSE_OWN = new Set(["embed", "v1", "api", "favicon.ico", "robots.txt", "sitemap.xml", "assets", "static"]);

/**
 * A board read as an import reads it: counts its jobs. The company's name comes from the jobs when
 * the system puts it there (Personio, Recruitee, Breezy), otherwise from `name`.
 */
async function checkByReading(ats: Ats, token: string, name: () => Promise<string | null>) {
  const jobs = await readBoard({ name: token, ats, token });
  const fromJobs = jobs.find((job) => job.company && job.company !== token)?.company ?? null;
  return { jobs: jobs.length, wanted: jobs.length, companyName: jobs.length ? fromJobs ?? (await name()) : null };
}

/** A board checked by the number of jobs it says it has: for systems that need a request a job, where reading them all would be wasteful. */
async function checkByCount(count: () => Promise<number | undefined>, name: () => Promise<string | null>) {
  const jobs = Number(await count()) || 0;
  return { jobs, wanted: jobs, companyName: jobs ? await name() : null };
}

/** A page's <title>, as the company's name. */
async function pageTitle(url: string) {
  const response = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
  const title = response.ok ? (await response.text()).match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] : undefined;
  return title ? decodeEntities(title).trim() : null;
}

/** The company's name, from its BambooHR careers page. */
async function bambooName(host: string) {
  const response = await fetch(`${host}/careers`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
  const html = response.ok ? await response.text() : "";
  const name = html.match(/<meta[^>]+property="og:site_name"[^>]+content="([^"]+)"/i)?.[1];
  return name ? decodeEntities(name).trim() : null;
}

export const DISCOVERABLE = Object.keys(SOURCES) as Ats[];

/** The board a crawled URL names on a hiring system, if any. */
export const boardInUrl = (ats: Ats, url: string) => SOURCES[ats]?.token(url) ?? null;

/** The company's name, from its board: for a board found without one. */
export const boardName = async (ats: Ats, token: string) => (await SOURCES[ats]?.check(token))?.companyName ?? null;

/** The board any link names, on whichever system we read: a careers or apply link. */
export function boardOfLink(url: string): { ats: Ats; token: string } | null {
  for (const ats of DISCOVERABLE) {
    const token = boardInUrl(ats, url);
    if (token) return { ats, token };
  }
  return null;
}

/**
 * Checks boards found some way other than Common Crawl and records them in found_boards, as found
 * via `foundVia`. A board already recorded keeps its first origin; it's checked again when older than
 * `recheckDays`. Boards imports already read, from our list or a job site, are skipped.
 */
export async function checkFoundBoards(
  /** `name` is the company's name where the board was found, for boards that don't say it themselves. */
  boards: { ats: Ats; token: string; name?: string | null }[],
  foundVia: "portfolio" | "hackernews" | "website" | "workingnomads",
  { recheckDays = 7, workers = 4 } = {},
  log: (line: string) => void = () => {},
) {
  const since = new Date(Date.now() - recheckDays * 86_400_000);
  const unique = [...new Map(boards.map((b) => [`${b.ats}:${b.token}`, b])).values()];
  const known = new Map((await prisma.foundBoard.findMany({ select: { ats: true, token: true, checkedAt: true, jobs: true, companyName: true } }))
    .map((b) => [`${b.ats}:${b.token}`, b]));
  const read = new Set((await prisma.board.findMany({ where: { active: true, origin: { notIn: ["commoncrawl", "portfolio", "hackernews", "website", "workingnomads", "atslist"] } }, select: { ats: true, token: true } }))
    .map((b) => `${b.ats}:${b.token.toLowerCase()}`));
  const queue = unique.filter((b) => {
    const k = `${b.ats}:${b.token}`;
    const row = known.get(k);
    return !read.has(k) && (!row || row.checkedAt < since || (row.jobs > 0 && !row.companyName));
  });
  log(`  ${unique.length} boards, ${queue.length} to check`);
  let checked = 0;
  let withJobs = 0;
  async function worker() {
    for (let board = queue.shift(); board; board = queue.shift()) {
      const { ats, token } = board;
      let row: { jobs: number; wanted: number; companyName: string | null; error: string | null };
      try {
        row = { ...(await SOURCES[ats]!.check(token)), error: null };
        row.companyName ??= row.jobs ? board.name?.trim() || null : null;
      } catch (error) {
        // Refused for asking too much: that says nothing about the board, so it stays due.
        if (/^429 /.test(String((error as Error).message))) {
          await sleep(5_000);
          continue;
        }
        row = { jobs: 0, wanted: 0, companyName: null, error: String((error as Error).message ?? error).slice(0, 200) };
      }
      await prisma.foundBoard.upsert({
        where: { ats_token: { ats, token } },
        create: { ats, token, ...row, foundVia, checkedAt: new Date() },
        update: { ...row, checkedAt: new Date() },
      });
      if (row.wanted) withJobs++;
      if (++checked % 100 === 0) log(`  checked ${checked} of ${unique.length}, ${withJobs} with jobs`);
      await sleep(250);
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  return { boards: unique.length, checked, withJobs };
}

/** Common Crawl's index server is often overloaded: retried with longer and longer waits. */
async function indexGet(url: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(300_000) });
      if (response.ok) return await response.text();
      // No pages matched in that crawl.
      if (response.status === 404) return "";
      if (attempt >= 6 || response.status < 500) throw new Error(`${response.status} from ${url}`);
    } catch (error) {
      if (attempt >= 6) throw error;
    }
    await sleep(attempt * 20_000);
  }
}

/** Every board named in the latest `crawls` crawls. A crawl that won't answer is skipped. */
export async function boardsInCrawls(ats: Ats, crawls: number, log: (line: string) => void = () => {}) {
  const source = SOURCES[ats];
  if (!source) throw new Error(`No Common Crawl discovery for ${ats}`);
  const ids = (JSON.parse(await indexGet(`${INDEX}/collinfo.json`)) as { id: string }[]).slice(0, crawls).map((c) => c.id);
  const tokens = new Set<string>();
  for (const id of ids) for (const query of source.queries) {
    const base = `${INDEX}/${id}-index?url=${encodeURIComponent(query)}&output=json`;
    try {
      const { pages } = JSON.parse(await indexGet(`${base}&showNumPages=true`)) as { pages: number };
      let missed = 0;
      for (let page = 0; page < pages; page++) {
        try {
          for (const line of (await indexGet(`${base}&fl=url&page=${page}`)).split("\n")) {
            if (!line) continue;
            const token = source.token((JSON.parse(line) as { url: string }).url);
            if (token) tokens.add(token);
          }
        } catch {
          missed++;
        }
      }
      log(`  ${id} ${query}: ${tokens.size} ${ats} boards so far${missed ? ` (${missed} of ${pages} index pages wouldn't load)` : ""}`);
    } catch (error) {
      log(`  ${id} ${query}: skipped, ${String((error as Error).message ?? error)}`);
    }
  }
  return tokens;
}

/**
 * Checks boards from Common Crawl not checked in `recheckDays`, plus known boards due a recheck,
 * and saves what each has. Returns how many were checked and how many have jobs we want.
 */
export async function discoverBoards(
  ats: Ats,
  { crawls = 6, recheckDays = 7, workers = 4 } = {},
  log: (line: string) => void = () => {},
) {
  const source = SOURCES[ats]!;
  const found = await boardsInCrawls(ats, crawls, log);
  const since = new Date(Date.now() - recheckDays * 86_400_000);
  const known = await prisma.foundBoard.findMany({ where: { ats }, select: { token: true, checkedAt: true, jobs: true, companyName: true, foundVia: true } });
  // A board with jobs but no name was checked when only remote and hybrid jobs counted: due again.
  const fresh = new Set(known.filter((b) => b.checkedAt > since && !(b.jobs > 0 && !b.companyName)).map((b) => b.token));
  // Boards from the open list have their own check, with a filter: this one would let back in what that left out.
  for (const b of known) if (b.foundVia === "atslist") fresh.add(b.token);
  // Boards imports already read, from our list or found through a job site, need no check.
  for (const b of await prisma.board.findMany({ where: { ats, active: true, origin: { not: "commoncrawl" } }, select: { token: true } })) fresh.add(b.token.toLowerCase());
  const todo = [...new Set([...found, ...known.map((b) => b.token)])].filter((token) => !fresh.has(token));
  log(`  ${found.size} ${ats} boards in Common Crawl, ${known.length} known, ${todo.length} to check`);

  let checked = 0;
  let withJobs = 0;
  const queue = [...todo];
  const refusals = new Map<string, number>();
  async function worker() {
    for (let token = queue.shift(); token; token = queue.shift()) {
      let row: { jobs: number; wanted: number; companyName: string | null; error: string | null };
      try {
        row = { ...(await source.check(token)), error: null };
      } catch (error) {
        // Refused for asking too much: that says nothing about the board. Tried again later, then left for the next discovery.
        if (/^429 /.test(String((error as Error).message))) {
          refusals.set(token, (refusals.get(token) ?? 0) + 1);
          if (refusals.get(token)! < 3) queue.push(token);
          await sleep(60_000);
          continue;
        }
        row = { jobs: 0, wanted: 0, companyName: null, error: String((error as Error).message ?? error).slice(0, 200) };
      }
      await prisma.foundBoard.upsert({
        where: { ats_token: { ats, token } },
        create: { ats, token, ...row, checkedAt: new Date() },
        update: { ...row, checkedAt: new Date() },
      });
      if (row.wanted) withJobs++;
      if (++checked % 250 === 0) log(`  checked ${checked} of ${todo.length}, ${withJobs} with jobs`);
      await sleep(250);
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  log(`  checked ${checked}, ${withJobs} with jobs`);
  return { checked, withJobs };
}
