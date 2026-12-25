import type { BoardJob, KnownJobs } from "./ats.ts";
import type { Ats } from "./companies.ts";
import { clip, httpsOnly, postedDate, USER_AGENT, workplaceOf } from "./http.ts";
import { jobPostingLd } from "./readers.ts";
import { pageLinks, robotsAllow, robotsFor } from "./site-pages.ts";
import { decodeEntities, guessCategory, htmlToLines } from "./text.ts";

/**
 * Companies that list their jobs only on their own website, with no hiring system we could read:
 * their careers page links to a page for each job. Both are read at each import, as the site's
 * robots.txt allows, one page at a time.
 *
 * A job page's date comes from its schema.org data: a JobPosting, or else the date the page was
 * published, which site builders like WordPress add by themselves. Without either the job is left out.
 *
 * Only for companies on our own list (`w(...)` in companies.ts), each looked at by hand first: on
 * other sites a link like /careers/benefits would be taken for a job.
 */

const PAUSE_MS = 500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A job's own page: one step below a careers or jobs folder, like /career/project-engineer/. */
const JOB_PATH = /\/(?:careers?|jobs?|vacanc(?:y|ies)|(?:open-)?positions?|openings?)\/([^/]+)\/?$/i;

/** The job pages a careers page links to on its own site, by their id: the last part of the address. Exported for tests. */
export function ownJobLinks(html: string, page: string): Map<string, string> {
  const { origin } = new URL(page);
  const jobs = new Map<string, string>();
  for (const { url } of pageLinks(html, page)) {
    const link = new URL(url);
    const id = link.origin === origin ? link.pathname.match(JOB_PATH)?.[1] : undefined;
    if (id && !jobs.has(id)) jobs.set(id, origin + link.pathname);
  }
  return jobs;
}

/** The page's words about the job: its main text, without the menu and footer around it. */
function mainText(html: string) {
  const start = html.search(/<div[^>]+class="[^"]*\bentry-content\b/i);
  if (start >= 0) return html.slice(start).split(/<\/article>|<footer\b/i)[0];
  return html.match(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ?? "";
}

/** One job from its page, or null without a title or a date. Exported for tests. */
export function ownSiteJob(html: string, applyUrl: string, id: string, token: string, base: { company: string; source: Ats }): BoardJob | null {
  const ld = jobPostingLd(html);
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "";
  const title = decodeEntities(String(ld?.title ?? heading.replace(/<[^>]*>/g, " "))).replace(/\s+/g, " ").trim();
  const postedAt = postedDate(ld?.datePosted ?? html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1]);
  if (!title || !postedAt) return null;
  const address = [ld?.jobLocation].flat()[0]?.address;
  // WordPress sites name the job's place in a class on the page: "job-location-hungary".
  const tagged = html.match(/<article\b[^>]*class="[^"]*\bjob-location-([a-z-]+)/i)?.[1];
  const where = [address?.addressLocality, address?.addressRegion, address?.addressCountry?.name ?? address?.addressCountry].filter((part) => typeof part === "string" && part).join(", ")
    || (tagged ?? "").split("-").filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
  const type = [ld?.employmentType].flat()[0];
  return {
    ...base, id: `website-${encodeURIComponent(token)}-${id}`, title,
    ...workplaceOf(ld?.jobLocationType === "TELECOMMUTE" ? "remote" : null, `${where} ${title}`),
    category: guessCategory(title), type: typeof type === "string" ? type : null,
    hiresIn: clip(where || "On-site"), applyUrl, salary: null, postedAt, teamZone: null, coreHours: null,
    description: htmlToLines(String(ld?.description ?? mainText(html))),
  };
}

async function getPage(url: string) {
  return fetch(url, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, signal: AbortSignal.timeout(30_000) });
}

/** Every job on a company's own careers page. `token` is the page's address without https://. */
export async function readOwnSite(token: string, base: { company: string; source: Ats }, known?: KnownJobs): Promise<BoardJob[]> {
  const url = httpsOnly(`https://${token}`)!;
  const rules = await robotsFor(new URL(url).origin);
  const allowed = (address: string) => robotsAllow(rules, new URL(address).pathname);
  if (!allowed(url)) throw new Error(`robots.txt keeps us out of ${url}`);
  const page = await getPage(url);
  if (!page.ok) throw new Error(`${page.status} ${page.statusText} from ${url}`);
  const jobs: BoardJob[] = [];
  for (const [id, applyUrl] of ownJobLinks(await page.text(), page.url)) {
    const saved = known?.get(id);
    if (!allowed(applyUrl)) continue;
    await sleep(PAUSE_MS);
    const response = await getPage(applyUrl);
    // The list can still link to a job just taken down. Any other failure keeps the company's jobs as they were.
    if (response.status === 404 || response.status === 410) continue;
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${applyUrl}`);
    const job = ownSiteJob(await response.text(), applyUrl, id, token, base);
    // The first date we saw stays, so a job whose page is edited doesn't look new.
    if (job) jobs.push({ ...job, postedAt: saved?.postedAt ?? job.postedAt });
  }
  return jobs;
}
