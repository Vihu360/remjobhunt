import { prisma } from "../db.ts";
import type { Prisma } from "../generated/prisma/client.ts";
import { tellSite } from "../site.ts";
import { outdateCaches, shown, type Salary } from "../jobs.ts";
import { readBoard, type ImportedJob, type KnownJobs } from "./ats.ts";
import { BOARDS, type Board } from "./companies.ts";
import { companyIdentity, companyKey, loadResolutions, matchJobs, resolveCompanies, type DiscoverySource } from "./direct-boards.ts";
import { fillDescriptions } from "./about.ts";
import { fillLogos } from "./logos.ts";
import { lookUpNewCompany } from "./company-info.ts";
import { fillFounders, fillHiringContacts } from "./people.ts";
import { fillWebsites } from "./websites.ts";
import { fillOwnLinks } from "./own-links.ts";
import { boardCompanySlug, closeDroppedBoards, FAILING_HOURS, markDuplicates, saveBoardFailure, saveBoardJobs, type Origin } from "./save.ts";
import { fetchNextLeap } from "./nextleap.ts";
import { fetchRemoteOk } from "./remoteok.ts";
import { fetchWellfound } from "./wellfound.ts";
import { fetchWeWorkRemotely } from "./weworkremotely.ts";
import { fetchYCombinator, ycWorkplace } from "./ycombinator.ts";

/** The longest an import spends on one hiring system's boards. Those left keep their jobs and go first next time. */
const LANE_MINUTES = 45;
const WORKDAY_MINUTES = 25;
/** Boards read at once on one hiring system. */
const LANE_READERS = 4;

const key = (board: Board) => `${board.ats}:${board.token}`;

/**
 * How often each discovery site is read again, in hours; 0 turns it off.
 * Wellfound takes a few thousand page loads; We Work Remotely is 11 feeds, which it says to read hourly;
 * Y Combinator is one company list plus the pages of the companies due that hour, about 30.
 */
const EVERY_HOURS: Record<DiscoverySource, number> = {
  wellfound: Number(process.env.WELLFOUND_EVERY_HOURS ?? 24),
  weworkremotely: Number(process.env.WEWORKREMOTELY_EVERY_HOURS ?? 1),
  ycombinator: Number(process.env.YCOMBINATOR_EVERY_HOURS ?? 1),
  // 12 small API calls; the feeds change a few times an hour.
  remoteok: Number(process.env.REMOTEOK_EVERY_HOURS ?? 1),
  // About 120 list pages; few new jobs an hour.
  nextleap: Number(process.env.NEXTLEAP_EVERY_HOURS ?? 6),
  // Read by `npm run discover -- --source=remjobs` (and the daily discovery), never by an import.
  remjobs: 0,
  // The same, with --source=himalayas: about two hours of requests.
  himalayas: 0,
};

/** The last listing from one site, or from all of them. Only used to find companies' own boards; never shown. */
export async function loadListing(source?: DiscoverySource): Promise<ImportedJob[]> {
  // An empty title is remjobs' record of reading a company page that listed no jobs.
  const rows = await prisma.discoveryListing.findMany({ where: { ...(source && { source }), title: { not: "" } } });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    company: r.companyName,
    source: r.source,
    category: "other",
    type: r.employmentType,
    salary: (r.salary as Salary | null) ?? null,
    hiresIn: r.locationText,
    applyUrl: r.applyUrl ?? "",
    postedAt: r.postedAt.toISOString(),
    teamZone: null,
    coreHours: null,
    description: r.description ? r.description.split("\n") : [],
    ...(r.source === "ycombinator" && { workplace: ycWorkplace(r.locationText) }),
    ...(r.companySlug !== null && { via: { companySlug: r.companySlug, ats: r.atsHint } }),
  }));
}

/** Replaces one site's saved listing. */
export async function saveListing(source: DiscoverySource, jobs: ImportedJob[]) {
  const rows = [...new Map(jobs.map((job) => [job.id, job])).values()].map((job) => ({
    id: job.id,
    source,
    companyKey: companyKey(job.company),
    companyName: job.company,
    companySlug: job.via?.companySlug ?? null,
    atsHint: job.via?.ats ?? null,
    title: job.title,
    locationText: job.hiresIn,
    employmentType: job.type,
    salary: (job.salary ?? undefined) as Prisma.InputJsonValue | undefined,
    // Kept only for the site whose jobs are shown.
    applyUrl: source === "ycombinator" ? job.applyUrl || null : null,
    description: source === "ycombinator" ? job.description.join("\n") : "",
    postedAt: new Date(job.postedAt),
  }));
  await prisma.$transaction([
    prisma.discoveryListing.deleteMany({ where: { source } }),
    prisma.discoveryListing.createMany({ data: rows }),
  ]);
}

interface Planned {
  board: Board;
  origin: Origin;
  /** The company's jobs on discovery sites, when it was found through one. */
  listed: ImportedJob[];
  /** Jobs shown as they are, without a board read: a YC company's YC jobs. */
  shown?: ImportedJob[];
}

/**
 * One board's jobs, each remote, hybrid or on-site as the board says. A job the board marks on-site
 * that Wellfound lists as remote counts as remote. We Work Remotely's region labels aren't trusted for
 * that: it shows many office jobs of large companies as "Anywhere in the World". Nor are
 * Y Combinator's, where a company's remote label is often only for some of its jobs.
 */
async function boardJobs({ board, listed }: Planned): Promise<ImportedJob[]> {
  const all = await readBoard(board, ASKS_PER_JOB.has(board.ats) ? await knownJobs(board) : undefined);
  const pairs = new Map(matchJobs(listed, all).map((p) => [p.board.id, p.listed]));
  return all.flatMap(({ remote, ...job }) => {
    const match = pairs.get(job.id);
    // The board's word on hybrid wins over a listing calling the job remote.
    const vouched = !remote && job.workplace === "onsite" && match?.source === "wellfound";
    return [{
      ...job,
      company: board.name,
      workplace: vouched ? "remote" as const : job.workplace,
      hiresIn: vouched ? match.hiresIn : job.hiresIn,
      salary: job.salary ?? match?.salary ?? null,
      type: job.type ?? match?.type ?? null,
    }];
  });
}

/** Systems that need a request a job for its details: imports reuse what's saved instead. */
const ASKS_PER_JOB = new Set<Board["ats"]>(["bamboohr", "workday", "smartrecruiters", "breezy", "personio", "rippling", "pinpoint", "oracle", "website", "jazzhr", "paylocity"]);

/** A board's open jobs as last saved, by their id on the board, with the old ones that are only remembered. Exported for tests. */
export async function knownJobs(board: Board): Promise<KnownJobs> {
  const rows = await prisma.job.findMany({
    where: { closedAt: null, board: { ats: board.ats, token: board.token } },
    select: { externalId: true, description: true, locationText: true, postedAt: true, employmentType: true, salaryMin: true, salaryMax: true, salaryCurrency: true, salaryPeriod: true },
  });
  const old = await prisma.oldJob.findMany({ where: { board: { ats: board.ats, token: board.token } } });
  const known: KnownJobs = new Map(old.map((r) => [r.externalId, {
    description: [], hiresIn: r.locationText, postedAt: r.postedAt.toISOString(), savedType: r.employmentType, salary: null,
  }]));
  for (const r of rows) known.set(r.externalId, {
    description: r.description ? r.description.split("\n") : [],
    hiresIn: r.locationText,
    postedAt: r.postedAt.toISOString(),
    savedType: r.employmentType,
    salary: r.salaryCurrency && r.salaryPeriod
      ? { min: Number(r.salaryMin), max: Number(r.salaryMax), currency: r.salaryCurrency, period: r.salaryPeriod }
      : null,
  });
  return known;
}

/**
 * Reads every board, a few at a time, into the database: our own list, plus the boards found
 * for companies listed on Wellfound, We Work Remotely, Remote OK, NextLeap and Y Combinator. Each company has one board, so each
 * job is read once. A board that fails keeps its jobs from last time.
 */
export async function importJobs(log: (line: string) => void = () => {}, { forceWellfound = false, allYCombinator = false } = {}) {
  const run = await prisma.importRun.create({ data: {} });
  try {
    const listed = [
      ...(await readSource("wellfound", log, forceWellfound)),
      ...(await readSource("weworkremotely", log, false)),
      ...(await readSource("remoteok", log, false)),
      ...(await readSource("nextleap", log, false)),
      ...(await readSource("ycombinator", log, allYCombinator, { all: allYCombinator })),
    ];
    const resolutions = listed.length ? await resolveCompanies(listed, log) : await loadResolutions();
    // remjobs and Himalayas companies are searched for by their own discovery, which takes hours:
    // imports only use the boards it has found, from the saved search results above.
    for (const source of ["remjobs", "himalayas"] as const) {
      const saved = await loadListing(source);
      if (saved.length) log(`  ${NAMES[source]}: ${new Set(saved.map((job) => companyKey(job.company))).size} companies from the last discovery`);
      // A loop, not push(...saved): spreading 100k+ rows overflows the call stack.
      for (const job of saved) listed.push(job);
    }

    // Our own list first: a company on it always uses that board.
    const plan = new Map<string, Planned>(BOARDS.map((board) => [key(board), { board, origin: "curated", listed: [] }]));
    const ownCompanies = new Set(BOARDS.map((b) => companyKey(b.name)));
    for (const [company, jobs] of Map.groupBy(listed, (job) => companyKey(job.company))) {
      const resolution = resolutions[company];
      if (!resolution?.board) continue;
      const own = ownCompanies.has(company) ? BOARDS.find((b) => companyKey(b.name) === company)! : null;
      const board = own ?? resolution.board;
      const entry = plan.get(key(board)) ?? { board, origin: resolution.source, listed: [] };
      entry.listed.push(...jobs);
      plan.set(key(board), entry);
    }

    // Boards found in Common Crawl, on investors' portfolio boards or on Hacker News, for companies not already read another way.
    // Companies are matched however their name is written: "Acme Inc." on one board is "Acme" on another.
    const plannedCompanies = new Set([...plan.values()].map((p) => companyIdentity(p.board.name)));
    // One shown to be another company by the same name is read as well, under its own website (namesakes.ts).
    const namesakes = new Set<string>();
    for (const found of await prisma.foundBoard.findMany({ where: { wanted: { gt: 0 }, companyName: { not: null } } })) {
      const board: Board = { name: found.companyName!, ats: found.ats, token: found.token, ...(found.ownWebsite && { website: found.ownWebsite }) };
      if (plan.has(key(board))) continue;
      const [taken, company] = board.website ? [namesakes, boardCompanySlug(board)] : [plannedCompanies, companyIdentity(board.name)];
      if (taken.has(company)) continue;
      plan.set(key(board), { board, origin: found.foundVia, listed: [] });
      taken.add(company);
    }

    // YC companies without a board of their own: their YC jobs, applied for on ycombinator.com.
    for (const [company, jobs] of Map.groupBy(listed.filter((job) => job.source === "ycombinator"), (job) => companyKey(job.company))) {
      if (resolutions[company]?.board || plannedCompanies.has(companyIdentity(jobs[0].company))) continue;
      const shown = jobs.filter((job) => job.applyUrl.startsWith("https://www.ycombinator.com/"));
      const slug = jobs.find((job) => job.via?.companySlug)?.via?.companySlug;
      if (!slug || !shown.length) continue;
      const board: Board = { name: jobs[0].company, ats: "ycombinator", token: slug };
      plan.set(key(board), { board, origin: "ycombinator", listed: [], shown });
    }

    // The boards read longest ago go first, so an import cut off by a restart carries on where it stopped.
    // Each hiring system has its own lane: one that makes us wait (Workable, Workday) can't hold up the others.
    const readAt = new Map((await prisma.board.findMany({ select: { ats: true, token: true, lastCheckedAt: true } })).map((b) => [`${b.ats}:${b.token}`, b.lastCheckedAt?.getTime() ?? 0]));
    const oldest = [...plan].sort(([a], [b]) => (readAt.get(a) ?? 0) - (readAt.get(b) ?? 0)).map(([, planned]) => planned);
    const lanes = Map.groupBy(oldest, (p) => p.board.ats);
    let ok = 0;
    let failed = 0;
    let changed = 0;
    let closed = 0;
    async function worker(queue: Planned[], until: number) {
      for (let entry = queue.shift(); entry && Date.now() < until; entry = queue.shift()) {
        try {
          const jobs = entry.shown ?? await boardJobs(entry);
          const result = await saveBoardJobs(entry.board, entry.origin, jobs);
          changed += result.changed;
          closed += result.closed;
          ok++;
          // A new company gets its logo and description now, not in the capped catch-up below.
          if (result.listed) await lookUpNewCompany(result.companyId, entry.board).catch(() => {});
        } catch (error) {
          const message = String((error as Error).message ?? error);
          failed++;
          // Not even the failure could be saved: the other boards still get read.
          const result = await saveBoardFailure(entry.board, entry.origin, message).catch((failure) => {
            log(`  ${entry.board.name} (${entry.board.ats}): its failure couldn't be saved: ${String((failure as Error).message ?? failure)}`);
            return { closed: 0 };
          });
          closed += result.closed;
          log(result.closed
            ? `  ${entry.board.name} (${entry.board.ats}) has failed for ${FAILING_HOURS} hours, closed its ${result.closed} jobs: ${message}`
            : `  ${entry.board.name} (${entry.board.ats}) failed, kept its earlier jobs: ${message}`);
        }
      }
    }
    const counts = Map.groupBy(plan.values(), (p) => p.origin);
    log(`  Reading ${plan.size} boards: ${[...counts].map(([origin, list]) => `${list.length} ${origin === "curated" ? "on our list" : `found through ${origin}`}`).join(", ")}…`);
    const started = Date.now();
    await Promise.all([...lanes].map(async ([ats, lane]) => {
      const until = started + (ats === "workday" ? WORKDAY_MINUTES : LANE_MINUTES) * 60_000;
      await Promise.all(Array.from({ length: LANE_READERS }, () => worker(lane, until)));
      if (lane.length) log(`  ${ats}: out of time, ${lane.length} boards left for the next import`);
    }));
    closed += await closeDroppedBoards([...plan.values()].map((p) => p.board));
    const duplicates = await markDuplicates();
    if (duplicates) log(`  ${duplicates} open jobs hidden as duplicates of another listing of the same job`);
    await fillLogos(400, log).catch((error) => log(`  Logos failed: ${String((error as Error).message ?? error)}`));
    await fillDescriptions(300, log).catch((error) => log(`  Company descriptions failed: ${String((error as Error).message ?? error)}`));
    await fillWebsites(200, log).catch((error) => log(`  Websites failed: ${String((error as Error).message ?? error)}`));
    await fillOwnLinks(500, log).catch((error) => log(`  Apply links failed: ${String((error as Error).message ?? error)}`));
    await fillFounders(400, log).catch((error) => log(`  Founders failed: ${String((error as Error).message ?? error)}`));
    await fillHiringContacts(log).catch((error) => log(`  Hiring contacts failed: ${String((error as Error).message ?? error)}`));

    // Jobs the site shows: open, not duplicates, posted within SHOW_DAYS.
    const jobsOpen = await prisma.job.count({ where: shown() });
    await prisma.importRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), boardsOk: ok, boardsFailed: failed, jobsOpen } });
    outdateCaches();
    await tellSite("jobs", "places");
    return { boardsOk: ok, boardsFailed: failed, changed, closed, duplicates, jobsOpen };
  } catch (error) {
    await prisma.importRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), error: String((error as Error).message ?? error) } });
    throw error;
  }
}

const NAMES: Record<DiscoverySource, string> = { wellfound: "Wellfound", weworkremotely: "We Work Remotely", ycombinator: "Y Combinator", remoteok: "Remote OK", nextleap: "NextLeap", remjobs: "remjobs", himalayas: "Himalayas" };

/** One site's listing: read again when due, otherwise the saved one. A failed read keeps the saved one. */
async function readSource(source: DiscoverySource, log: (line: string) => void, force: boolean, { all = false } = {}) {
  const name = NAMES[source];
  const hours = EVERY_HOURS[source];
  if (hours <= 0 && !force) return [];
  const earlier = await loadListing(source);
  const last = (await prisma.discoveryListing.aggregate({ where: { source }, _max: { seenAt: true } }))._max.seenAt;
  if (!force && last && Date.now() - last.getTime() < hours * 3_600_000) {
    log(`  ${name}: kept ${earlier.length} jobs read at ${last.toISOString()}`);
    return earlier;
  }

  log(`  ${name}: reading…`);
  try {
    let jobs: ImportedJob[];
    if (source === "wellfound" || source === "ycombinator") {
      const result = source === "wellfound" ? await fetchWellfound(log) : await fetchYCombinator(log, { all });
      // Companies whose own pages were skipped keep their other jobs from last time.
      const skipped = new Set(result.partial);
      const ids = new Set(result.jobs.map((job) => job.id));
      const carried = earlier.filter((job) => skipped.has(job.company) && !ids.has(job.id));
      jobs = [...result.jobs, ...carried];
      if (carried.length || result.note) log(`  ${name}: kept ${carried.length} jobs from last time${result.note ? ` (${result.note})` : ""}`);
    } else if (source === "remoteok") {
      jobs = await fetchRemoteOk(log);
    } else if (source === "nextleap") {
      jobs = await fetchNextLeap(log);
    } else {
      jobs = await fetchWeWorkRemotely(log);
    }
    log(`  ${name}: ${jobs.length} jobs from ${new Set(jobs.map((job) => companyKey(job.company))).size} companies`);
    await saveListing(source, jobs);
    return jobs;
  } catch (error) {
    // Not saved, so the next import tries again.
    log(`  ${name} failed, kept ${earlier.length} earlier jobs: ${String((error as Error).message ?? error)}`);
    return earlier;
  }
}
