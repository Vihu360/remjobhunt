import type { Ats } from "./companies.ts";
import { boardOfLink, checkFoundBoards } from "./commoncrawl.ts";

/**
 * Working Nomads, a remote job board, read only to find companies' own boards: its public job
 * search (robots.txt allows everything) gives each job's apply link, which is usually the job on
 * the company's board on a hiring system we read. Its jobs and text are never shown.
 * About 6,000 jobs in a handful of requests, once a day.
 */

const SEARCH = "https://www.workingnomads.com/jobsapi/_search";
const UA = "RemotejobsImporter/0.1";
const PAGE = 1000;
/** The most a search can page through. */
const WINDOW = 10_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface NomadJob {
  company: string;
  applyUrl: string;
}

/** Every open job's company and apply link. */
async function nomadJobs(log: (line: string) => void): Promise<NomadJob[]> {
  const jobs: NomadJob[] = [];
  for (let from = 0; from < WINDOW; from += PAGE) {
    const response = await fetch(SEARCH, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": UA },
      // Sorted, so pages don't overlap.
      body: JSON.stringify({ from, size: PAGE, sort: ["_doc"], _source: ["company", "apply_url", "expired"] }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`${response.status} from Working Nomads`);
    const data: any = await response.json();
    const hits: any[] = data?.hits?.hits ?? [];
    for (const { _source: job } of hits) {
      if (job?.company && job.apply_url && String(job.expired) !== "True") jobs.push({ company: String(job.company), applyUrl: String(job.apply_url) });
    }
    const total = Number(data?.hits?.total?.value ?? 0);
    if (hits.length < PAGE || from + PAGE >= total) break;
    if (from + PAGE >= WINDOW) log(`  Working Nomads: only the first ${WINDOW} of ${total} jobs can be read`);
    await sleep(1_000);
  }
  return jobs;
}

/**
 * Ashby boards named like a domain (jobs.ashbyhq.com/kraken.com). The crawl search leaves these out,
 * as crawled URLs with a dot there are mostly files; an apply link is always a board.
 */
function ashbyWithDot(url: string): { ats: Ats; token: string } | null {
  const token = url.match(/^https?:\/\/jobs\.ashbyhq\.com\/([a-z0-9_-]+(?:\.[a-z0-9_-]+)+)(?:[/?#]|$)/i)?.[1].toLowerCase();
  return token ? { ats: "ashby", token } : null;
}

/** The boards that jobs' apply links point to, each with the company's name. Exported for tests. */
export function boardsOfJobs(jobs: NomadJob[]): { ats: Ats; token: string; name: string }[] {
  return jobs.flatMap((job) => {
    let url = job.applyUrl;
    try {
      url = decodeURI(url);
    } catch {
      // Not encoded the usual way: use it as it is.
    }
    const board = boardOfLink(url) ?? ashbyWithDot(url);
    return board ? [{ ...board, name: job.company.trim() }] : [];
  });
}

/** Reads Working Nomads' jobs and checks the boards their apply links point to. */
export async function discoverWorkingNomads(log: (line: string) => void = () => {}) {
  const jobs = await nomadJobs(log);
  const boards = boardsOfJobs(jobs);
  log(`  Working Nomads: ${jobs.length} jobs from ${new Set(jobs.map((j) => j.company)).size} companies, ${boards.length} apply links on boards we read`);
  return checkFoundBoards(boards, "workingnomads", {}, log);
}
