import { prisma } from "../db.ts";
import { SHOW_DAYS } from "../jobs.ts";
import { readBoard, type BoardJob } from "./ats.ts";
import { boardName } from "./commoncrawl.ts";
import type { Ats, Board } from "./companies.ts";
import { LongWait } from "./http.ts";

/**
 * "ATS job boards directory" by StoreSignal (https://github.com/storesignalhq/ats-job-boards,
 * CC BY 4.0): an open list of 31,000+ company boards on hiring systems we read. Only the boards'
 * names are used; jobs are read from the boards themselves.
 *
 * Most of the list isn't for this site (local employers, large companies, quiet boards), so unlike
 * boards found other ways these must pass `judge`, each time they're checked. One that doesn't is
 * kept in found_boards with nothing wanted, so imports leave it out.
 */

const LIST = "https://raw.githubusercontent.com/storesignalhq/ats-job-boards/HEAD/boards.csv";
const SYSTEMS = new Set<string>(["greenhouse", "ashby", "lever", "workable", "smartrecruiters", "recruitee", "personio", "teamtailor", "bamboohr", "breezy", "pinpoint", "rippling"] satisfies Ats[]);
/** Boards with more jobs than this are large employers, marketplaces or reposters: left out, and not read when the list says so. */
const MAX_OPEN = 300;
/** A company with this many open jobs or fewer counts as small. */
const SMALL = 30;
const RECHECK_KEPT_DAYS = 7;
const RECHECK_LEFT_OUT_DAYS = 14;
const PAUSE_MS = 400;
const DAY = 86_400_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface ListedBoard { ats: Ats; token: string; name: string | null; open: number }

/** The boards in the list's CSV (ats, slug, company_name, open_jobs, ...). Exported for tests. */
export function parseList(csv: string): ListedBoard[] {
  return csv.split(/\r?\n/).slice(1).flatMap((line) => {
    const cells = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1]?.replaceAll('""', '"') ?? m[2] ?? "").trim());
    const [ats, slug = "", name = "", open] = cells;
    // The token goes into addresses, some as a subdomain: nothing but a plain name is let through.
    if (!SYSTEMS.has(ats) || !/^[a-z0-9][a-z0-9_.-]*$/i.test(slug)) return [];
    const token = slug.toLowerCase();
    return [{ ats: ats as Ats, token, name: name && name.toLowerCase() !== token ? name : null, open: Number(open) || 0 }];
  });
}

export type Verdict = "keep" | "too large" | "quiet" | "reposts" | "not remote or a startup";

const STARTUP_WORK = new Set<string>(["engineering", "data", "design", "product"]);

/**
 * Whether a board belongs on the site, by its jobs posted within SHOW_DAYS: mostly remote ones, or a
 * small company where at least a third are remote or in software, data, design or product. `open` is
 * how many jobs the list says it has: some systems are read only for recent ones, which makes a large
 * employer look small. Exported for tests.
 */
export function judge(jobs: Pick<BoardJob, "title" | "postedAt" | "workplace" | "category">[], open = 0, now = Date.now()): Verdict {
  // The list's own count can be old.
  if (Math.max(jobs.length, open) > MAX_OPEN) return "too large";
  const recent = jobs.filter((job) => now - Date.parse(job.postedAt) <= SHOW_DAYS * DAY);
  if (!recent.length) return "quiet";
  const titles = new Set(recent.map((job) => job.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()));
  if (recent.length >= 20 && titles.size < recent.length / 2) return "reposts";
  const remote = recent.filter((job) => job.workplace === "remote").length;
  if (remote >= recent.length / 2) return "keep";
  const fitting = recent.filter((job) => job.workplace === "remote" || STARTUP_WORK.has(job.category)).length;
  return Math.max(jobs.length, open) <= SMALL && fitting >= recent.length / 3 ? "keep" : "not remote or a startup";
}

async function fetchList() {
  const response = await fetch(LIST, { headers: { "user-agent": "RemotejobsImporter/0.1" }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${response.status} from the board list`);
  return parseList(await response.text());
}

/**
 * Checks the list's boards that are new to us or due again, for at most `budgetMs`; the rest wait for
 * the next run. Each hiring system is read by one worker, with a pause between boards.
 */
export async function discoverAtsList(
  log: (line: string) => void = () => {},
  { budgetMs = 3 * 3_600_000, list = fetchList, read = readBoard as (board: Board) => Promise<BoardJob[]>, nameOf = boardName, pauseMs = PAUSE_MS } = {},
) {
  const deadline = Date.now() + budgetMs;
  const listed = await list();
  const key = (b: { ats: Ats; token: string }) => `${b.ats}:${b.token.toLowerCase()}`;
  const known = new Map((await prisma.foundBoard.findMany({ select: { ats: true, token: true, foundVia: true, checkedAt: true, wanted: true } })).map((b) => [key(b), b]));
  const reading = new Set((await prisma.board.findMany({ where: { active: true, origin: { not: "atslist" } }, select: { ats: true, token: true } })).map(key));
  const due = [...new Map(listed.map((b) => [key(b), b])).values()].filter((b) => {
    if (b.open > MAX_OPEN || reading.has(key(b))) return false;
    const row = known.get(key(b));
    if (!row) return true;
    // Found another way first: that way's checks look after it.
    if (row.foundVia !== "atslist") return false;
    return Date.now() - row.checkedAt.getTime() > (row.wanted ? RECHECK_KEPT_DAYS : RECHECK_LEFT_OUT_DAYS) * DAY;
  });
  // Boards already on the site first, then ones never checked.
  due.sort((a, b) => Number(Boolean(known.get(key(b))?.wanted)) - Number(Boolean(known.get(key(a))?.wanted)) || Number(known.has(key(a))) - Number(known.has(key(b))));
  log(`  Board list: ${listed.length} boards, ${due.length} to check`);

  const counts: Record<Verdict | "unreadable", number> = { keep: 0, "too large": 0, quiet: 0, reposts: 0, "not remote or a startup": 0, unreadable: 0 };
  let checked = 0;
  await Promise.all([...Map.groupBy(due, (b) => b.ats)].map(async ([ats, queue]) => {
    let refused = 0;
    for (const { token, name, open } of queue) {
      if (Date.now() > deadline) return;
      let row: { jobs: number; wanted: number; companyName: string | null; error: string | null };
      try {
        const jobs = await read({ name: name ?? token, ats, token });
        const verdict = judge(jobs, open);
        const keep = verdict === "keep";
        const companyName = name ?? jobs.find((job) => job.company && job.company !== token)?.company ?? (keep ? await nameOf(ats, token) : null);
        // Without a name it can't be shown, nor matched to a company we have.
        row = { jobs: jobs.length, wanted: keep && companyName ? jobs.length : 0, companyName, error: null };
        counts[verdict]++;
        refused = 0;
      } catch (error) {
        // Refused for asking too much: that says nothing about the board, so it stays due.
        if (error instanceof LongWait || /^429 /.test(String((error as Error).message))) {
          if (++refused >= 3) return log(`  Board list: ${ats} is refusing requests, left for the next run`);
          await sleep(60_000);
          continue;
        }
        row = { jobs: 0, wanted: 0, companyName: name, error: String((error as Error).message ?? error).slice(0, 200) };
        counts.unreadable++;
      }
      await prisma.foundBoard.upsert({
        where: { ats_token: { ats, token } },
        create: { ats, token, ...row, foundVia: "atslist", checkedAt: new Date() },
        update: { ...row, checkedAt: new Date() },
      });
      if (++checked % 500 === 0) log(`  Board list: checked ${checked} of ${due.length}, kept ${counts.keep}`);
      await sleep(pauseMs);
    }
  }));
  log(`  Board list: checked ${checked}: ${JSON.stringify(counts)}`);
  return { boards: listed.length, checked, withJobs: counts.keep };
}
