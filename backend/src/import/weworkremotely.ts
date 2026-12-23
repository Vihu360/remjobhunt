import type { ImportedJob } from "./ats.ts";
import { decodeEntities } from "./text.ts";

/**
 * We Work Remotely, read only to learn which companies are hiring remotely. Its jobs are never
 * shown: each company's jobs come from its own board, with the company's own apply link.
 *
 * Only the public RSS feeds are read. Job pages sit behind a bot check and the apply
 * redirects are closed to robots (robots.txt), so neither is fetched.
 */

const BASE = "https://weworkremotely.com";
const USER_AGENT = "RemotejobsImporter/0.1";

// One feed a category: together they list every current job; the front-page feed has only the latest 100.
const FEEDS = [
  "remote-programming-jobs", "remote-full-stack-programming-jobs", "remote-back-end-programming-jobs",
  "remote-front-end-programming-jobs", "remote-design-jobs", "remote-devops-sysadmin-jobs",
  "remote-management-and-finance-jobs", "remote-product-jobs", "remote-customer-support-jobs",
  "remote-sales-and-marketing-jobs", "all-other-remote-jobs",
];

/** Older posts are mostly filled; they'd only slow the board search down. */
const MAX_AGE_DAYS = 90;

const BOARD_LINKS: [RegExp, "greenhouse" | "ashby" | "lever" | "bamboohr"][] = [
  [/\/\/([a-z0-9-]+)\.bamboohr\.com\/(?:careers|jobs)/i, "bamboohr"],
  [/(?:boards|job-boards)\.greenhouse\.io\/(?:embed\/job_app\?for=)?([a-z0-9-]+)/i, "greenhouse"],
  [/jobs\.ashbyhq\.com\/([a-z0-9._-]+)/i, "ashby"],
  [/jobs\.lever\.co\/([a-z0-9._-]+)/i, "lever"],
];

const tag = (item: string, name: string) =>
  decodeEntities(item.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? "").trim();

/** A job's board, when the post links to it on Greenhouse, Ashby or Lever. */
export function boardHint(description: string) {
  for (const [pattern, ats] of BOARD_LINKS) {
    const token = description.match(pattern)?.[1];
    if (token && token !== "embed") return { companySlug: token.toLowerCase(), ats };
  }
  return null;
}

/** Turns one feed's XML into listing jobs. Exported for tests. */
export function parseFeed(xml: string, now = Date.now()): ImportedJob[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const [company, ...rest] = tag(item, "title").split(": ");
    const title = rest.join(": ").trim();
    const slug = (tag(item, "guid") || tag(item, "link")).split("?")[0].split("/remote-jobs/")[1];
    const posted = Date.parse(tag(item, "pubDate"));
    if (!company?.trim() || !title || !slug || !Number.isFinite(posted) || now - posted > MAX_AGE_DAYS * 86_400_000) return [];
    const hint = boardHint(decodeEntities(tag(item, "description")));
    return [{
      id: `weworkremotely-${slug}`,
      title,
      company: company.trim(),
      source: "weworkremotely" as const,
      category: "other" as const,
      type: tag(item, "type") || null,
      salary: null,
      hiresIn: tag(item, "region") || "Remote",
      applyUrl: "",
      postedAt: new Date(posted).toISOString(),
      teamZone: null,
      coreHours: null,
      description: [],
      ...(hint && { via: hint }),
    }];
  });
}

/** Reads every category feed, one at a time with a pause. Throws if most feeds fail. */
export async function fetchWeWorkRemotely(log: (line: string) => void = () => {}): Promise<ImportedJob[]> {
  const jobs = new Map<string, ImportedJob>();
  const failed: string[] = [];
  for (const feed of FEEDS) {
    try {
      const response = await fetch(`${BASE}/categories/${feed}.rss`, {
        headers: { "user-agent": USER_AGENT, accept: "application/rss+xml, application/xml" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      // The same job can sit in several categories; its id is the same in each.
      for (const job of parseFeed(await response.text())) jobs.set(job.id, job);
    } catch (error) {
      failed.push(`${feed}: ${(error as Error).message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (failed.length > FEEDS.length / 2) throw new Error(`${failed.length} of ${FEEDS.length} feeds failed (${failed[0]})`);
  if (failed.length) log(`  We Work Remotely: ${failed.length} feeds failed: ${failed.join("; ")}`);
  return [...jobs.values()];
}
