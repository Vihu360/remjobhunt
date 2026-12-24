import { prisma } from "../db.ts";
import { shown } from "../jobs.ts";
import { fillDescriptions, lookUpDescription } from "./about.ts";
import { fillLogos, setPageGap } from "./logos.ts";
import { fillOwnLinks, ownLinksLeft } from "./own-links.ts";
import { fillWebsites } from "./websites.ts";

// Looks up the website, logo, description and jobs' own pages of every company due a look, where an import does a few hundred a time.
// Safe to stop and run again: each company is saved as it's done. `--limit=20` looks up at most that many of each.
const limit = Number(process.argv.find((a) => a.startsWith("--limit="))?.slice(8) ?? Infinity);
/** Small, so a run notices quickly that an import has started. */
const BATCH = 50;
/** Half an import's pace, to stay well under the job boards' limits. */
setPageGap(2000);
/** A host that refuses us is left alone for an hour (see politePage), and then a little longer. */
const REST_MS = 65 * 60_000;
const started = Date.now();
const log = (line: string) => console.log(`[${Math.round((Date.now() - started) / 60_000)} min] ${line.trim()}`);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const left = {
  websites: () => prisma.company.count({ where: { websiteUrl: null, websiteCheckedAt: null, jobs: { some: shown() } } }),
  logos: () => prisma.company.count({ where: { logoUrl: null, logoCheckedAt: null, jobs: { some: { closedAt: null } } } }),
  "apply links": ownLinksLeft,
  descriptions: () => prisma.company.count({ where: { description: null, descriptionCheckedAt: null, jobs: { some: { closedAt: null } } } }),
};

/** Runs a lookup batch by batch until none are left. When a batch gets nowhere, the host is refusing us: rest, then go on. */
async function fillAll(name: keyof typeof left, fill: (batch: number) => Promise<number>, beforeEach = async () => {}) {
  let rests = 0;
  let before = await left[name]();
  log(`${name}: ${before} companies to look up`);
  for (let done = 0; before > 0 && done < limit; done += BATCH) {
    await beforeEach();
    await fill(Math.min(BATCH, limit - done));
    const now = await left[name]();
    log(`${name}: ${now} left`);
    if (now >= before) {
      if (++rests > 3) return log(`${name}: stopped, the job boards keep refusing requests. Run this again later.`);
      log(`${name}: the job boards are refusing requests, resting for ${REST_MS / 60_000} minutes`);
      await sleep(REST_MS);
    }
    before = now;
  }
}

/** Companies whose website was found after their description was looked for: their site may have one. */
async function describeFromNewWebsites() {
  const companies = (await prisma.company.findMany({
    where: { description: null, websiteUrl: { not: null }, websiteCheckedAt: { not: null }, descriptionCheckedAt: { not: null } },
    select: { id: true, careersUrl: true, websiteUrl: true, websiteCheckedAt: true, descriptionCheckedAt: true },
  })).filter((c) => c.websiteCheckedAt! > c.descriptionCheckedAt!).slice(0, limit);
  let found = 0;
  const queue = [...companies];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let company = queue.shift(); company; company = queue.shift()) {
      // No board: only the website is read.
      if (await lookUpDescription(company, undefined).catch(() => null)) found++;
    }
  }));
  log(`Descriptions from newly found websites: found ${found} of ${companies.length}`);
}

/** An import asks the same job boards for a lot, so the two take turns. */
async function importDone() {
  const running = () => prisma.importRun.findFirst({ where: { finishedAt: null, startedAt: { gt: new Date(Date.now() - 3 * 3_600_000) } } });
  if (!(await running())) return;
  log("Job boards: paused while an import runs");
  while (await running()) await sleep(15_000);
}

try {
  // Companies' own websites first: each is a different host, and a logo found there saves a request to the job board.
  await fillAll("websites", (n) => fillWebsites(n, log, 10 * 60_000));
  await describeFromNewWebsites();
  await fillAll("apply links", (n) => fillOwnLinks(n, log, 10 * 60_000));
  // Then the job boards, one kind of lookup at a time.
  await fillAll("logos", (n) => fillLogos(n, log), importDone);
  await fillAll("descriptions", (n) => fillDescriptions(n, log), importDone);
  log("Done.");
} finally {
  await prisma.$disconnect();
}
