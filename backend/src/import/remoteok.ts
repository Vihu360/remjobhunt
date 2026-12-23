import type { ImportedJob } from "./ats.ts";
import { decodeEntities } from "./text.ts";
import { boardHint } from "./weworkremotely.ts";

/**
 * Remote OK, read only to learn which companies are hiring remotely, like We Work Remotely.
 * Its jobs are never shown: each company's jobs come from its own board, with the company's own apply link.
 *
 * Only the public JSON API is read (robots.txt allows it). It gives the latest 100 jobs of a tag,
 * so a few tags together cover what is current.
 */

const BASE = "https://remoteok.com/api";
const USER_AGENT = "RemotejobsImporter/0.1";

/** Tags whose feeds together list nearly every current job; a job sits in several. */
const TAGS = ["", "dev", "engineer", "design", "marketing", "sales", "support", "finance", "product", "devops", "exec", "non-tech"];

/** Older posts are mostly filled; they'd only slow the board search down. */
const MAX_AGE_DAYS = 90;

interface RemoteOkJob {
  id?: string | number;
  slug?: string;
  date?: string;
  company?: string;
  position?: string;
  location?: string;
  description?: string;
  apply_url?: string;
}

/** Turns one API answer into listing jobs. The first entry is the terms notice, not a job. Exported for tests. */
export function parseApi(entries: unknown, now = Date.now()): ImportedJob[] {
  if (!Array.isArray(entries)) throw new Error("Remote OK answered something other than a list");
  return (entries as RemoteOkJob[]).flatMap((entry) => {
    const company = decodeEntities(entry.company ?? "").trim();
    const title = decodeEntities(entry.position ?? "").trim();
    const posted = Date.parse(entry.date ?? "");
    if (!entry.id || !company || !title || !Number.isFinite(posted) || now - posted > MAX_AGE_DAYS * 86_400_000) return [];
    const hint = boardHint(decodeEntities(`${entry.description ?? ""} ${entry.apply_url ?? ""}`));
    return [{
      id: `remoteok-${entry.id}`,
      title,
      company,
      source: "remoteok" as const,
      category: "other" as const,
      type: null,
      salary: null,
      hiresIn: decodeEntities(entry.location ?? "").trim() || "Remote",
      applyUrl: "",
      postedAt: new Date(posted).toISOString(),
      teamZone: null,
      coreHours: null,
      description: [],
      ...(hint && { via: hint }),
    }];
  });
}

/** Reads every tag's feed, one at a time with a pause. Throws if most feeds fail. */
export async function fetchRemoteOk(log: (line: string) => void = () => {}): Promise<ImportedJob[]> {
  const jobs = new Map<string, ImportedJob>();
  const failed: string[] = [];
  for (const tag of TAGS) {
    try {
      const response = await fetch(tag ? `${BASE}?tag=${tag}` : BASE, {
        headers: { "user-agent": USER_AGENT, accept: "application/json" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      for (const job of parseApi(await response.json())) jobs.set(job.id, job);
    } catch (error) {
      failed.push(`${tag || "all"}: ${(error as Error).message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  if (failed.length > TAGS.length / 2) throw new Error(`${failed.length} of ${TAGS.length} feeds failed (${failed[0]})`);
  if (failed.length) log(`  Remote OK: ${failed.length} feeds failed: ${failed.join("; ")}`);
  return [...jobs.values()];
}
