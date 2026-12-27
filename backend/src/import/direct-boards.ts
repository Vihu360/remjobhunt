import { prisma } from "../db.ts";
import { NOT_A_JOB, readBoard, type BoardJob, type ImportedJob } from "./ats.ts";
import { teamtailorHost, zohoHost } from "./readers.ts";
import { BOARDS, type Ats, type Board } from "./companies.ts";
import { ensureBoard } from "./save.ts";

/**
 * Jobs from discovery sites (Wellfound, We Work Remotely) are shown only through the company's
 * own board. For each company they list we look for its board on Greenhouse, Ashby or Lever,
 * and accept a board only when it lists the titles the company has on those sites.
 * A company is searched once, whichever sites list it.
 */

export type DiscoverySource = "wellfound" | "weworkremotely" | "ycombinator" | "remoteok" | "nextleap" | "remjobs" | "himalayas";

export interface Resolution {
  name: string;
  /** The site the company was first found on. */
  source: DiscoverySource;
  board: Board | null;
  /** The company's job board page, when found. */
  careersUrl: string | null;
  /** How many of its listed titles the board had when checked. */
  matched: number;
  /** Whether the site gave the company's board name and system when it was checked. */
  hinted: boolean;
  checkedAt: string;
}

const RECHECK_DAYS = 7;
const SEARCHABLE: Ats[] = ["greenhouse", "ashby", "lever", "bamboohr"];

/** What earlier searches found, by company key. */
export async function loadResolutions(): Promise<Record<string, Resolution>> {
  const rows = await prisma.boardSearch.findMany({ include: { board: true } });
  return Object.fromEntries(rows.map((r) => [r.companyKey, {
    name: r.name,
    source: r.source,
    board: r.board ? { name: r.name, ats: r.board.ats, token: r.board.token } : null,
    careersUrl: r.careersUrl,
    matched: r.matched,
    hinted: r.hinted,
    checkedAt: r.checkedAt.toISOString(),
  }]));
}

/** Saves the given companies' results, making a board row for each board found. */
export async function saveResolutions(resolutions: Record<string, Resolution>, keys: Iterable<string> = Object.keys(resolutions)) {
  for (const key of keys) {
    const r = resolutions[key];
    await prisma.$transaction(async (tx) => {
      const board = r.board ? await ensureBoard(tx, r.board, r.source, r.careersUrl) : null;
      const data = { name: r.name, boardId: board?.id ?? null, careersUrl: r.careersUrl, matched: r.matched, hinted: r.hinted, checkedAt: new Date(r.checkedAt) };
      // The site a company was first found on stays its source.
      await tx.boardSearch.upsert({ where: { companyKey: key }, create: { companyKey: key, source: r.source, ...data }, update: data });
    });
  }
}

export const companyKey = (name: string) => name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Legal endings that don't make a different company: "Acme Inc." is "Acme". */
const LEGAL = / (incorporated|inc|llc|l l c|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|s a|sas|srl|bv|b v|nv|oy|ab|as|aps|pty|pte|kk|spa|sl|sarl|lp|llp|pvt|private)$/;

/** One company however its name is written on different boards: lowercased, without punctuation, "The" or legal endings. */
export function companyIdentity(name: string) {
  let key = companyKey(name).replace(/^the /, "");
  for (let next = key.replace(LEGAL, ""); next !== key && next; next = key.replace(LEGAL, "")) key = next;
  return key;
}

const BOARD_PAGES: Record<Ats, (token: string) => string> = {
  greenhouse: (t) => `https://boards.greenhouse.io/${t}`,
  ashby: (t) => `https://jobs.ashbyhq.com/${t}`,
  lever: (t) => `https://jobs.lever.co/${t}`,
  bamboohr: (t) => `https://${t}.bamboohr.com/careers`,
  workday: (t) => { const [host, site] = t.split("/"); return `https://${host}.myworkdayjobs.com/${site}`; },
  workable: (t) => `https://apply.workable.com/${t}/`,
  smartrecruiters: (t) => `https://jobs.smartrecruiters.com/${t}`,
  personio: (t) => `https://${t}.jobs.personio.de`,
  recruitee: (t) => `https://${t}.recruitee.com`,
  breezy: (t) => `https://${t}.breezy.hr`,
  rippling: (t) => `https://ats.rippling.com/${t}/jobs`,
  gem: (t) => `https://jobs.gem.com/${t}`,
  teamtailor: (t) => `${teamtailorHost(t)}/jobs`,
  pinpoint: (t) => `https://${t}.pinpointhq.com`,
  oracle: (t) => { const [host, site] = t.split("/"); return `https://${host}.oraclecloud.com/hcmUI/CandidateExperience/en/sites/${site}`; },
  keka: (t) => `https://${t}.keka.com/careers/`,
  zoho: (t) => `${zohoHost(t)}/jobs/Careers`,
  hibob: (t) => `https://${t}.careers.hibob.com`,
  jazzhr: (t) => `https://${t}.applytojob.com/apply`,
  paylocity: (t) => `https://recruiting.paylocity.com/recruiting/jobs/All/${t}`,
  ycombinator: (t) => `https://www.ycombinator.com/companies/${t}/jobs`,
  website: (t) => `https://${t}`,
};
/** The careers page a board is on. */
export const boardUrl = ({ ats, token }: Pick<Board, "ats" | "token">) => BOARD_PAGES[ats](token);


const plain = (title: string) => title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Looser: drops brackets, a trailing " - location", and remote or region words. */
const loose = (title: string) =>
  plain(
    title
      .replace(/\(.*?\)|\[.*?\]/g, " ")
      .replace(/\s[-–—|]\s(remote|hybrid|us|usa|uk|eu|emea|apac|latam|anywhere|worldwide|[a-z ]*,).*$/i, " ")
      .replace(/\b(remote|hybrid|fully|anywhere|worldwide)\b/gi, " "),
  );

/** Pairs each listed job with the same job on the company's board, when there is one. */
export function matchJobs(listed: ImportedJob[], board: BoardJob[]) {
  const byPlain = new Map<string, BoardJob[]>();
  const byLoose = new Map<string, BoardJob[]>();
  for (const job of board) {
    if (NOT_A_JOB.test(job.title)) continue;
    byPlain.set(plain(job.title), [...(byPlain.get(plain(job.title)) ?? []), job]);
    byLoose.set(loose(job.title), [...(byLoose.get(loose(job.title)) ?? []), job]);
  }
  return listed.flatMap((wf) => {
    const exact = byPlain.get(plain(wf.title));
    const near = exact ?? byLoose.get(loose(wf.title));
    // Several board jobs with one title (one per country, say): the first is the same role.
    return near?.length ? [{ listed: wf, board: near[0] }] : [];
  });
}

/** Board names to try: the site's own name for the company's board, then forms of its name. */
function tokensFor(name: string, slug: string) {
  const lower = name.normalize("NFKD").toLowerCase().replace(/[̀-ͯ]/g, "");
  const squashed = lower.replace(/[^a-z0-9]/g, "");
  const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
  const trimmed = squashed.replace(/(inc|llc|ltd|labs|lab|hq|ai|io|app|technologies|technology|tech|software|co)$/, "");
  return [...new Set([slug.replace(/-\d+$/, ""), squashed, words.join("-"), trimmed, words[0]?.length >= 4 ? words[0] : ""])]
    .filter((t) => t.length >= 2 && /^[a-z0-9-]+$/.test(t))
    .slice(0, 5);
}

/** Whether a board job's text names the company, as "Acme" for "Acme Labs, Inc.". */
function mentions(job: BoardJob, name: string) {
  const core = companyKey(name).replace(/\b(inc|llc|ltd|gmbh|labs?|hq|ai|io|app|technologies|technology|tech|software|co|the)\b/g, " ").replace(/\s+/g, " ").trim();
  if (core.length < 3) return false;
  const text = ` ${companyKey(job.description.join(" "))} `;
  return text.includes(` ${core} `) || text.includes(` ${core.replace(/ /g, "")} `);
}

/** Every job on a board, read once per run. A missing board reads as empty. */
export function boardReader() {
  const cache = new Map<string, Promise<BoardJob[]>>();
  return (board: Board) => {
    const key = `${board.ats}:${board.token}`;
    if (!cache.has(key)) cache.set(key, readBoard(board).catch(() => []));
    return cache.get(key)!;
  };
}

/**
 * Finds the boards of listed companies not checked in the last week, and saves what it found.
 * Companies already on our own list always use that board, so a company never gets two.
 * `only` looks again for companies with no board yet, on those hiring systems alone: for a newly added one.
 */
export async function resolveCompanies(
  listedJobs: ImportedJob[],
  log: (line: string) => void = () => {},
  { recheck = false, only }: { recheck?: boolean; only?: Ats[] } = {},
) {
  const resolutions = await loadResolutions();
  const ours = new Map(BOARDS.map((b) => [companyKey(b.name), b]));
  const groups = new Map<string, ImportedJob[]>();
  for (const job of listedJobs) groups.set(companyKey(job.company), [...(groups.get(companyKey(job.company)) ?? []), job]);

  const stale = (key: string) => {
    const r = resolutions[key];
    if (!r || recheck || Date.now() - Date.parse(r.checkedAt) > RECHECK_DAYS * 86_400_000) return true;
    // Added to our own list since it was found elsewhere: switch to our board.
    const own = ours.get(key);
    if (own && (r.board?.ats !== own.ats || r.board?.token !== own.token)) return true;
    // Not found without a site's hints, which we now have: worth another look.
    return !r.board && !r.hinted && groups.get(key)!.some((job) => job.via);
  };
  const todo = only
    ? [...groups.keys()].filter((key) => !ours.has(key) && resolutions[key] && !resolutions[key].board)
    : [...groups.keys()].filter(stale);
  log(`  Direct boards: ${groups.size} listed companies, ${todo.length} to check`);
  if (!todo.length) return resolutions;

  const read = boardReader();
  let done = 0;
  let found = 0;
  let unsaved: string[] = [];
  const queue = [...todo];

  async function worker() {
    for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
      const jobs = groups.get(key)!;
      const name = jobs[0].company;
      const hinted = jobs.map((j) => j.via?.ats).find((a): a is Ats => SEARCHABLE.includes(a as Ats));
      const candidates: Board[] = ours.has(key)
        ? [ours.get(key)!]
        : (only ?? (hinted ? [hinted] : SEARCHABLE)).flatMap((ats) =>
            tokensFor(name, jobs.find((j) => j.via?.companySlug)?.via?.companySlug ?? "").map((token) => ({ name, ats, token })));

      // A company listed on both sites counts as found on Wellfound, the older source.
      const source: DiscoverySource = resolutions[key]?.source ?? (jobs.some((j) => j.source === "wellfound") ? "wellfound" : jobs[0].source as DiscoverySource);
      let result: Resolution = { name, source, board: null, careersUrl: null, matched: 0, checkedAt: new Date().toISOString(), hinted: jobs.some((j) => j.via) };
      for (const board of candidates) {
        const pairs = matchJobs(jobs, await read(board));
        const matched = pairs.length;
        // One shared title could be another company with the same board name, so one match
        // also needs the company named in the job text. Our own list is trusted as it is.
        if (matched >= 2 || (matched === 1 && (ours.has(key) || mentions(pairs[0].board, name)))) {
          result = { ...result, board: { ...board, name }, careersUrl: BOARD_PAGES[board.ats](board.token), matched };
          found++;
          break;
        }
      }
      resolutions[key] = result;
      unsaved.push(key);
      if (++done % 250 === 0) {
        log(`  Direct boards: checked ${done} of ${todo.length}, found ${found}`);
        const batch = unsaved;
        unsaved = [];
        await saveResolutions(resolutions, batch);
      }
    }
  }

  // One host for every company on a single system: go slower there.
  await Promise.all(Array.from({ length: only ? 6 : 16 }, worker));
  await saveResolutions(resolutions, unsaved);
  log(`  Direct boards: checked ${done}, found ${found} more`);
  return resolutions;
}
