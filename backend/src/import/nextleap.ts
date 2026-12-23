import type { ImportedJob } from "./ats.ts";
import { decodeEntities } from "./text.ts";

/**
 * NextLeap, read only to learn which companies are hiring, mostly in India. Its jobs are copies of
 * companies' own postings, so they are never shown: each company's jobs come from its own board.
 *
 * Only the public job list is read, through the same endpoint its /jobs pages use (robots.txt
 * allows both). Applying there needs a NextLeap login; we never log in.
 */

const LIST = "https://nextleap.app/api/v1/jobs/get-jobs";
const USER_AGENT = "RemotejobsImporter/0.1";

/** The site's four job areas: design, engineering, product management and data analysis. */
const FUNCTIONS = ["Design", "Engineering", "Product Management", "Analyst"];
const PAGE_SIZE = 50;
/** Lists are mostly newest first; reading stops at a page with nothing this recent. Older jobs are mostly filled. */
const MAX_AGE_DAYS = 30;
/** A safety stop, well above what MAX_AGE_DAYS needs (about 30 pages for engineering). */
const MAX_PAGES = 60;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "17 Dec" → the most recent 17 December not more than a day ahead of now. Null when unreadable. */
export function dayMonth(text: string, now = Date.now()): number | null {
  const match = text.trim().match(/^(\d{1,2})\s+([A-Z][a-z]{2})/);
  const month = match ? MONTHS.indexOf(match[2]) : -1;
  if (!match || month < 0) return null;
  const year = new Date(now).getUTCFullYear();
  const time = Date.UTC(year, month, Number(match[1]));
  return time > now + 86_400_000 ? Date.UTC(year - 1, month, Number(match[1])) : time;
}

interface Card {
  title?: { text?: string; subText?: string };
  callouts?: { text?: { text?: string } }[];
  cardAction?: { uri?: string };
  footNote?: { text?: { subText?: string } };
}

/** One list page's cards as listing jobs. Exported for tests. */
export function parseList(page: { list?: Card[] }, now = Date.now()): ImportedJob[] {
  return (page.list ?? []).flatMap((card) => {
    const title = decodeEntities(card.title?.text ?? "").trim();
    const company = decodeEntities(card.title?.subText ?? "").trim();
    const id = card.cardAction?.uri?.split("/").filter(Boolean).at(-1);
    const posted = dayMonth(card.footNote?.text?.subText ?? "", now);
    if (!title || !company || !id || posted === null) return [];
    const [place, type] = (card.callouts ?? []).map((c) => decodeEntities(c.text?.text ?? "").trim());
    return [{
      id: `nextleap-${id}`,
      title,
      company,
      source: "nextleap" as const,
      category: "other" as const,
      type: type || null,
      salary: null,
      hiresIn: place || "India",
      applyUrl: "",
      postedAt: new Date(posted).toISOString(),
      teamZone: null,
      coreHours: null,
      description: [],
    }];
  });
}

/** Reads each job area newest first, a page at a time with a pause, until jobs are older than MAX_AGE_DAYS. */
export async function fetchNextLeap(log: (line: string) => void = () => {}): Promise<ImportedJob[]> {
  const jobs = new Map<string, ImportedJob>();
  const failed: string[] = [];
  const oldest = Date.now() - MAX_AGE_DAYS * 86_400_000;
  for (const area of FUNCTIONS) {
    try {
      for (let pageNum = 1; pageNum <= MAX_PAGES; pageNum++) {
        const response = await fetch(LIST, {
          method: "POST",
          headers: { "user-agent": USER_AGENT, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ functions: [{ function: area }], pageNum, pageSize: PAGE_SIZE, refreshAttemptNum: 0, visibility: ["PUBLIC"] }),
          signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        const page = await response.json();
        const found = parseList(page);
        const fresh = found.filter((job) => Date.parse(job.postedAt) >= oldest);
        for (const job of fresh) jobs.set(job.id, job);
        await new Promise((resolve) => setTimeout(resolve, 1000));
        // Mostly newest first, with a few older jobs mixed in: stop at a page with nothing recent.
        if (!page.hasMore || !fresh.length) break;
      }
    } catch (error) {
      failed.push(`${area}: ${(error as Error).message}`);
    }
  }
  if (failed.length > FUNCTIONS.length / 2) throw new Error(`${failed.length} of ${FUNCTIONS.length} job areas failed (${failed[0]})`);
  if (failed.length) log(`  NextLeap: ${failed.length} job areas failed: ${failed.join("; ")}`);
  return [...jobs.values()];
}
