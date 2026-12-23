import type { ImportedJob } from "./ats.ts";
import { decodeEntities, guessCategory } from "./text.ts";
import { parsePay } from "./wellfound.ts";

/**
 * Y Combinator companies hiring remotely. A company's own board is shown when we find it;
 * otherwise its YC jobs are shown, applied for on ycombinator.com with a YC account.
 *
 * The list of hiring companies comes from yc-oss, a public copy of YC's company directory
 * refreshed daily (one file). Each remote company's jobs page on ycombinator.com, which robots.txt
 * allows, then gives its job titles and locations.
 *
 * ycombinator.com answers 429 after about 45 page loads close together, so pages are read one at a
 * time, and each import reads only the companies whose hour it is in a two-day cycle: about 30 an
 * hour, each company every two days. The others keep their jobs from last time.
 */
const COMPANIES_URL = "https://yc-oss.github.io/api/companies/hiring.json";
const UA = "RemotejobsImporter/0.1";
const PAUSE_MS = 2500;

const CYCLE_HOURS = 48;

/** The hour of the two-day cycle, 0 to 47, at which a company's page is read. */
export function hourOf(slug: string) {
  let hash = 0;
  for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % CYCLE_HOURS;
}

/** Remote, hybrid or on-site, from a YC job's location. */
export const ycWorkplace = (location: string) => (/remote/i.test(location) ? "remote" : /hybrid/i.test(location) ? "hybrid" : "onsite");

interface YcCompany {
  name: string;
  slug: string;
  status: string;
  regions: string[];
}

export interface YcResult {
  jobs: ImportedJob[];
  /** Companies whose page wasn't read this time: they keep last time's jobs. */
  partial: string[];
  note?: string;
}

const UNITS: Record<string, number> = { minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000, month: 2_629_800_000, year: 31_557_600_000 };

/** "about 1 year", "3 days", "less than a minute" (how YC dates posts) to a time before `now`. */
export function postedAgo(text: unknown, now: Date) {
  const match = String(text ?? "").match(/(\d+|an?)\s+(minute|hour|day|week|month|year)s?/i);
  if (!match) return now.toISOString();
  const count = /^an?$/i.test(match[1]) ? 1 : Number(match[1]);
  // Rounded to the day, so reading the page again tomorrow doesn't count as a change.
  const time = now.getTime() - count * UNITS[match[2].toLowerCase()];
  return new Date(Math.floor(time / 86_400_000) * 86_400_000).toISOString();
}

/** What a YC jobs page says about a job, as description lines: the full text is on the job's own page. */
function summary(post: any): string[] {
  const skills = Array.isArray(post.skills) ? post.skills.filter(Boolean).join(", ") : "";
  return [
    post.companyOneLiner && `${post.companyName}: ${post.companyOneLiner}${post.companyBatchName ? ` (YC ${post.companyBatchName})` : ""}.`,
    post.prettyRole && `• Role: ${post.prettyRole}${post.roleSpecificType ? `, ${post.roleSpecificType}` : ""}`,
    skills && `• Skills: ${skills}`,
    post.minExperience && `• Experience: ${post.minExperience}`,
    post.visa && `• Visa: ${post.visa}`,
    post.equityRange && `• Equity: ${post.equityRange}`,
    "The full description is on the job's Y Combinator page.",
  ].filter(Boolean).map((line) => decodeEntities(String(line)));
}

/** The jobs on one company's ycombinator.com jobs page, each remote, hybrid or on-site by its location. */
export function parseCompanyPage(html: string, slug: string, now = new Date()): ImportedJob[] {
  const match = html.match(/data-page="([^"]+)"/);
  if (!match) return [];
  const page = JSON.parse(decodeEntities(match[1])) as { props?: { jobPostings?: any[] } };
  return (page.props?.jobPostings ?? []).flatMap((post): ImportedJob[] => {
    const location = String(post.location ?? "");
    const title = String(post.title ?? "").trim();
    const company = String(post.companyName ?? "").trim();
    const path = String(post.url ?? "");
    if (!title || !company || !path.startsWith("/companies/")) return [];
    return [{
      id: `ycombinator-${post.id}`,
      title,
      company,
      source: "ycombinator",
      category: guessCategory(title, `${post.prettyRole ?? ""} ${post.roleSpecificType ?? ""}`),
      type: post.type ?? null,
      salary: parsePay(post.salaryRange),
      hiresIn: location || "On-site",
      workplace: ycWorkplace(location),
      // The job's public page; applying from it needs a YC account.
      applyUrl: `https://www.ycombinator.com${path}`,
      postedAt: postedAgo(post.createdAt, now),
      teamZone: null,
      coreHours: null,
      description: summary(post),
      via: { companySlug: slug, ats: null },
      ...(String(post.companyLogoUrl ?? "").startsWith("https://") && { companyLogo: post.companyLogoUrl }),
    }];
  });
}

/** Reads the companies due this hour, or with `all` every company (slowly: about 40 minutes). */
export async function fetchYCombinator(log: (line: string) => void = () => {}, { all = false, now = new Date() } = {}): Promise<YcResult> {
  const response = await fetch(COMPANIES_URL, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${response.status} reading the YC company list`);
  const companies = ((await response.json()) as YcCompany[]).filter((c) => c.status === "Active");
  const hour = Math.floor(now.getTime() / 3_600_000) % CYCLE_HOURS;
  const due = all ? companies : companies.filter((c) => hourOf(c.slug) === hour);
  log(`  Y Combinator: ${companies.length} active companies hiring, reading the jobs pages of ${due.length}…`);

  const jobs: ImportedJob[] = [];
  const partial = companies.filter((c) => !due.includes(c)).map((c) => c.name);
  let unread = 0;
  let stopped: string | null = null;
  let waits = 0;
  const queue = [...due];
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function worker() {
    for (let company = queue.shift(); company; company = queue.shift()) {
      if (stopped) {
        partial.push(company.name);
        unread++;
        continue;
      }
      try {
        const page = await fetch(`https://www.ycombinator.com/companies/${encodeURIComponent(company.slug)}/jobs`, {
          headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000),
        });
        if (page.status === 429 && all && waits < 15) {
          // A full read is worth a pause: wait for the limit to clear, then go on.
          waits++;
          log(`  Y Combinator: 429 after ${due.length - queue.length} pages, waiting 90s`);
          queue.unshift(company);
          await sleep(90_000);
          continue;
        }
        if (page.status === 429 || page.status === 403) {
          stopped = `${page.status} from ycombinator.com`;
          partial.push(company.name);
          unread++;
        } else if (page.ok) {
          jobs.push(...parseCompanyPage(await page.text(), company.slug));
        } else if (page.status !== 404) {
          partial.push(company.name);
          unread++;
        }
      } catch {
        partial.push(company.name);
        unread++;
      }
      await sleep(PAUSE_MS);
    }
  }
  await worker();

  return {
    jobs,
    partial,
    note: unread ? `${unread} due companies' pages weren't read${stopped ? ` (stopped: ${stopped})` : ""}; they keep last time's jobs` : undefined,
  };
}
