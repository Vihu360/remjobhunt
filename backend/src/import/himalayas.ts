import { prisma } from "../db.ts";
import type { ImportedJob } from "./ats.ts";
import { companyKey, resolveCompanies } from "./direct-boards.ts";
import { loadListing } from "./run.ts";

/**
 * Himalayas, the largest remote job board (over 100,000 jobs), read only to learn which companies
 * are hiring and their job titles: that is what the board search needs to find each company's own
 * board, where the jobs are read from. Its jobs are never shown, passed on or marked up as ours.
 *
 * Read through its public API with our key (HIMALAYAS_API_KEY): 20 jobs a request, at most 60
 * requests a minute and 10,000 a day, so the whole feed is about 6,500 requests, near two hours,
 * once a day. Imports use the boards found; they don't read the site.
 *
 * Jobs are saved every CHUNK as they're read, so a read that's stopped keeps what it got. Jobs
 * no longer in the feed are removed only after a read that got most of it.
 */

const API = "https://himalayas.app/jobs/api";
const UA = "RemotejobsImporter/0.1";
/** Just under its limit of 60 requests a minute. */
const GAP_MS = 1_100;
/** Leaves room in the 10,000 requests a day for anything else using the key. */
const MAX_REQUESTS = 9_000;
/** A read that stops early still removes jobs gone from the feed if it got this share of it. */
const ENOUGH = 0.8;
/** Jobs saved at a time. */
const CHUNK = 1000;
/** A full read this recent is not repeated: the feed is read once a day. */
const FRESH_HOURS = 20;
/** The listing row that records when the last full read finished. Its empty title keeps it out of listings. */
const READ_MARKER = "himalayas-read";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function page(cursor: string | null, key: string): Promise<any> {
  const url = `${API}?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  let limited = 0;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { authorization: `Bearer ${key}`, "user-agent": UA }, signal: AbortSignal.timeout(90_000) });
      if (response.ok) return await response.json();
      if (response.status === 429) {
        // Over the minute's allowance: wait it out. Still refused after a few minutes means the day's is used up.
        if (++limited >= 5) throw new Error("429 from Himalayas: the day's requests are used up");
        await sleep(61_000);
        attempt--;
        continue;
      }
      throw new Error(`${response.status} from Himalayas`);
    } catch (error) {
      if (attempt >= 4) throw error;
      await sleep(attempt * 15_000);
    }
  }
}

/** One Himalayas job as a listing: company, title and where it hires. Exported for tests. */
export function listingOf(job: any): ImportedJob | null {
  const company = String(job?.companyName ?? "").trim();
  const title = String(job?.title ?? "").trim();
  const id = String(job?.guid ?? "").split("/").pop();
  if (!company || !title || !id) return null;
  const places: string[] = Array.isArray(job.locationRestrictions) ? job.locationRestrictions.map(String) : [];
  const posted = Number(job.pubDate) * 1000;
  return {
    id: `himalayas-${id}`,
    title,
    company,
    source: "himalayas",
    category: "other",
    type: typeof job.employmentType === "string" ? job.employmentType : null,
    salary: null,
    hiresIn: places.length ? places.join(", ") : "Anywhere",
    applyUrl: "",
    postedAt: new Date(Number.isFinite(posted) && posted > 0 ? posted : Date.now()).toISOString(),
    teamZone: null,
    coreHours: null,
    description: [],
    // Its slug for the company is often the company's name on its hiring system too.
    ...(typeof job.companySlug === "string" && job.companySlug && { via: { companySlug: job.companySlug, ats: null } }),
  };
}

/** Saves jobs to the listing, as seen now; a job saved before is replaced. */
async function saveChunk(jobs: ImportedJob[], seenAt: Date) {
  const rows = [...new Map(jobs.map((job) => [job.id, job])).values()].map((job) => ({
    id: job.id,
    source: "himalayas" as const,
    companyKey: companyKey(job.company),
    companyName: job.company,
    companySlug: job.via?.companySlug ?? null,
    atsHint: null,
    title: job.title,
    locationText: job.hiresIn,
    employmentType: job.type,
    postedAt: new Date(job.postedAt),
    seenAt,
  }));
  await prisma.$transaction([
    prisma.discoveryListing.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } }),
    prisma.discoveryListing.createMany({ data: rows }),
  ]);
}

/** Reads the whole feed, page by page, saving it as it goes. */
async function readFeed(log: (line: string) => void, started: Date): Promise<{ saved: number; total: number; complete: boolean }> {
  const key = process.env.HIMALAYAS_API_KEY;
  if (!key) throw new Error("HIMALAYAS_API_KEY is not set");
  let buffer: ImportedJob[] = [];
  let saved = 0;
  const flush = async () => {
    if (!buffer.length) return;
    await saveChunk(buffer, started);
    saved += buffer.length;
    buffer = [];
  };
  let cursor: string | null = null;
  let total = 0;
  for (let request = 1; request <= MAX_REQUESTS; request++) {
    let data: any;
    try {
      data = await page(cursor, key);
    } catch (error) {
      await flush();
      log(`  Himalayas: stopped after ${saved} jobs: ${String((error as Error).message ?? error)}`);
      return { saved, total, complete: false };
    }
    total = Number(data?.totalCount ?? total);
    for (const job of data?.jobs ?? []) {
      const listing = listingOf(job);
      if (listing) buffer.push(listing);
    }
    if (buffer.length >= CHUNK) await flush();
    cursor = data?.nextCursor ?? null;
    if (!cursor || !(data?.jobs ?? []).length) {
      await flush();
      return { saved, total, complete: true };
    }
    if (request % 1000 === 0) log(`  Himalayas: read ${saved + buffer.length} of ${total} jobs`);
    await sleep(GAP_MS);
  }
  await flush();
  log(`  Himalayas: stopped at ${MAX_REQUESTS} requests, ${saved} of ${total} jobs`);
  return { saved, total, complete: false };
}

/**
 * Reads the feed into the saved listing, then searches for the boards of companies not yet
 * searched for. Jobs gone from the feed are dropped only when the read got most of it.
 */
export async function discoverHimalayas(log: (line: string) => void = () => {}, { force = false } = {}) {
  const marker = await prisma.discoveryListing.findUnique({ where: { id: READ_MARKER } });
  if (!force && marker && Date.now() - marker.seenAt.getTime() < FRESH_HOURS * 3_600_000) {
    log(`  Himalayas: read in full at ${marker.seenAt.toISOString()}, not read again yet`);
  } else {
    const started = new Date();
    const { saved, total, complete } = await readFeed(log, started);
    if (complete || saved >= total * ENOUGH) {
      const { count } = await prisma.discoveryListing.deleteMany({ where: { source: "himalayas", seenAt: { lt: started } } });
      await prisma.discoveryListing.create({ data: {
        id: READ_MARKER, source: "himalayas", companyKey: "", companyName: "", title: "", locationText: "", postedAt: new Date(), seenAt: new Date(),
      } });
      log(`  Himalayas: saved ${saved} jobs${count ? `, dropped ${count} no longer listed` : ""}`);
    } else {
      log(`  Himalayas: saved ${saved} of ${total} jobs; earlier ones kept until a fuller read`);
    }
  }
  const listed = await loadListing("himalayas");
  const resolutions = await resolveCompanies(listed, log);
  const keys = new Set(listed.map((job) => companyKey(job.company)));
  const found = [...keys].filter((key) => resolutions[key]?.board).length;
  return { companies: keys.size, found };
}
