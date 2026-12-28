import { APIError } from "dodopayments";
import express, { type ErrorRequestHandler } from "express";
import { z } from "zod";
import { accountRoutes, jobIds, webhookRoute } from "./account-routes.ts";
import { adFormRoutes, adRoutes } from "./ads.ts";
import { AccountError } from "./accounts.ts";
import { prisma, seedPlaces } from "./db.ts";
import { COMPANY_SORTS, getCompany, listCompanies } from "./companies.ts";
import { COUNTRIES } from "./geo.ts";
import { discoverAtsList } from "./import/ats-list.ts";
import { cleanUpDaily } from "./import/cleanup.ts";
import { DISCOVERABLE, discoverBoards } from "./import/commoncrawl.ts";
import { discoverHackerNews } from "./import/hackernews.ts";
import { discoverHimalayas } from "./import/himalayas.ts";
import { findNamesakes } from "./import/namesakes.ts";
import { discoverPortfolio } from "./import/portfolio.ts";
import { discoverRemjobs } from "./import/remjobs.ts";
import { searchWebsites } from "./import/website-boards.ts";
import { discoverWorkingNomads } from "./import/workingnomads.ts";
import { importJobs } from "./import/run.ts";
import { BadCursor, CATEGORIES, countriesWithJobs, EXPERIENCE, TOPICS, type Topic, getJob, jobsById, POSTED_WITHIN, searchJobs, shown, sitemapJobs, sitemapSummary, summary, type Experience, type PostedWithin } from "./jobs.ts";
import { findJobs } from "./job-address.ts";
import { logoRoutes } from "./company-logo.ts";
import { insight, report } from "./insights.ts";
import { perVisitor } from "./limits.ts";
import { mayReadCompanies, readGate, throughSite } from "./access.ts";
import { cityPlace, countryPlace, places } from "./places.ts";
import { isPremium, premiumGate } from "./premium.ts";
import { addSubscriber } from "./subscribers.ts";

const PORT = Number(process.env.PORT ?? 4000);
const REFRESH_HOURS = Number(process.env.IMPORT_EVERY_HOURS ?? 1);
/** Boards found in Common Crawl are checked again after this many days; 0 turns discovery off. */
const DISCOVER_EVERY_DAYS = Number(process.env.DISCOVER_EVERY_DAYS ?? 7);
const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

const app = express();
app.disable("x-powered-by");
app.use(webhookRoute);
// Everything else comes through the site.
app.use(throughSite);
app.use(adFormRoutes);
app.use(express.json({ limit: "10kb" }));
// The same for everyone, so before the gate, which tells browsers and the network not to keep an answer.
app.use(logoRoutes);
// Before every route: apply links and founder details only go to premium.
app.use(premiumGate);
app.use(accountRoutes);
app.use(adRoutes);
// Before the routes below: jobs and companies aren't given out in bulk.
app.use(readGate);

const flag = z.enum(["1", "true", "0", "false"]).transform((v) => v === "1" || v === "true");

const jobQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORIES.map((c) => c.id)).optional(),
  /** One company's jobs only, by its slug: "gitlab". */
  company: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,120}$/).optional(),
  /** Countries the person could work from, comma-separated ISO codes: "DE,PL". */
  country: z.string().transform((v) => [...new Set(v.toUpperCase().split(",").map((c) => c.trim()).filter(Boolean))])
    .pipe(z.array(z.string().refine((c) => COUNTRY_CODES.has(c), "Unknown country code")).max(50)).optional(),
  /** One city: its country's code and its slug, "GB-london". */
  city: z.string().regex(/^[A-Z]{2}-[a-z0-9-]{1,80}$/).optional(),
  anywhere: flag.optional(),
  /** Lowest top of the yearly pay range, in US dollars. */
  minPay: z.coerce.number().int().min(0).max(10_000_000).optional(),
  /** Posted within: 2h, 24h or 7d. Every job shown was posted within SHOW_DAYS. */
  posted: z.enum(Object.keys(POSTED_WITHIN) as [PostedWithin, ...PostedWithin[]]).optional(),
  /** One workplace or several, comma-separated: "remote,hybrid". All of them without it. */
  workplace: z.string().transform((v) => [...new Set(v.split(",").map((w) => w.trim()).filter(Boolean))])
    .pipe(z.array(z.enum(["remote", "hybrid", "onsite"])).max(3)).optional(),
  /** Internships only, or everything else. Both without it. */
  kind: z.enum(["job", "internship"]).optional(),
  /** Years of experience asked for, comma-separated ranges: "0-1,2-4", or "unstated". */
  experience: z.string().transform((v) => [...new Set(v.split(",").map((e) => e.trim()).filter(Boolean))])
    .pipe(z.array(z.enum(Object.keys(EXPERIENCE) as [Experience, ...Experience[]])).max(5)).optional(),
  /** One narrower kind of work inside a category: "legal". */
  topic: z.enum(Object.keys(TOPICS) as [Topic, ...Topic[]]).optional(),
  sort: z.enum(["newest", "pay"]).default("newest"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  /** Rows to skip, for numbered pages. Nobody pages past the first 500 jobs of a search: filters narrow it instead. */
  offset: z.coerce.number().int().min(0).max(475).optional(),
});

const companyQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORIES.map((c) => c.id)).optional(),
  sort: z.enum(COMPANY_SORTS).default("jobs"),
  limit: z.coerce.number().int().min(1).max(24).default(24),
  /** As with jobs, a search shows its first 20 pages. */
  offset: z.coerce.number().int().min(0).max(456).default(0),
});

const subscription = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  kind: z.enum(["candidate", "employer"]),
});

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

/** Open jobs, one page at a time: `offset` starts a numbered page. One company's jobs are premium. */
app.get("/api/jobs", async (req, res) => {
  const query = jobQuery.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Invalid filters.", issues: query.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
    return;
  }
  if (query.data.company) await mayReadCompanies(req);
  const [{ nextCursor: _, ...results }, about] = await Promise.all([searchJobs(query.data), summary()]);
  res.json({ ...results, ...about });
});

/** Several jobs by id, open or not, for the saved jobs page. A POST because the ids can be too long for an address. */
app.post("/api/jobs/lookup", async (req, res) => {
  const body = jobIds.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Send up to 50 job ids." });
    return;
  }
  res.json({ jobs: await jobsById(body.data.ids) });
});

app.get("/api/jobs/:id", async (req, res) => {
  const job = await getJob(req.params.id);
  if (!job) {
    res.status(404).json({ error: "This job is no longer listed." });
    return;
  }
  res.json(job);
});

/** A job's address now, from any it has had: the site forwards old addresses there. */
app.get("/api/job-address/:id", async (req, res) => {
  const job = (await findJobs([req.params.id])).get(req.params.id);
  if (!job) {
    res.status(404).json({ error: "We don't know this job." });
    return;
  }
  res.json({ id: job.address });
});

/** Every company we follow, hiring now or not, one page at a time: most jobs first, most recently hiring, or A to Z. Premium. */
app.get("/api/companies", async (req, res) => {
  const query = companyQuery.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Invalid filters.", issues: query.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
    return;
  }
  await mayReadCompanies(req);
  res.json(await listCompanies(query.data));
});

/** One company: what it does and what its open jobs have in common. Without premium, only its name, logo and number of jobs. Its jobs come from /api/jobs?company=<slug>. */
app.get("/api/companies/:slug", async (req, res) => {
  const company = await getCompany(req.params.slug.toLowerCase());
  if (!company) {
    res.status(404).json({ error: "We don't know this company." });
    return;
  }
  const { slug, name, logo, jobs } = company;
  res.json((await isPremium(req)) ? company : { slug, name, logo, jobs, locked: ["details"] });
});

/** Every country, with how many open jobs someone living there can apply for. */
app.get("/api/countries", async (_req, res) => {
  res.json({ countries: await countriesWithJobs() });
});

/** Continents, countries and cities with jobs, each with how many jobs and companies. */
app.get("/api/places", async (_req, res) => {
  res.json(await places());
});

/** One country, by its slug: its cities and the companies hiring there. */
app.get("/api/places/:country", async (req, res) => {
  const place = await countryPlace(req.params.country);
  if (!place) {
    res.status(404).json({ error: "No jobs there right now." });
    return;
  }
  res.json(place);
});

/** One city of a country, with the companies hiring there. */
app.get("/api/places/:country/:city", async (req, res) => {
  const place = await cityPlace(req.params.country, req.params.city);
  if (!place) {
    res.status(404).json({ error: "No jobs there right now." });
    return;
  }
  res.json(place);
});

/** Remote jobs in numbers: by type of work, country and experience, with typical pay. */
app.get("/api/insights", async (_req, res) => {
  res.json(await report());
});

const insightQuery = jobQuery.pick({ category: true, country: true, anywhere: true, experience: true, city: true, kind: true, topic: true });
/** The same numbers for one type of work, place, amount of experience, or internships. */
app.get("/api/insights/summary", async (req, res) => {
  const query = insightQuery.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Invalid filters." });
    return;
  }
  res.json(await insight(query.data));
});

/** What the sitemaps list: how many files of jobs there are. Companies aren't listed: that list is premium. */
app.get("/api/sitemap", async (_req, res) => {
  res.json(await sitemapSummary());
});

/** One sitemap file of jobs, numbered from 0. */
app.get("/api/sitemap/jobs/:file", async (req, res) => {
  const file = z.coerce.number().int().min(0).max(1000).safeParse(req.params.file);
  if (!file.success) {
    res.status(400).json({ error: "Give a file number from 0." });
    return;
  }
  res.json({ jobs: await sitemapJobs(file.data) });
});

app.post("/api/subscribers", perVisitor(20, 60), async (req, res) => {
  const body = subscription.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Enter a full email address, like name@example.com." });
    return;
  }
  await addSubscriber(body.data.email, body.data.kind);
  res.status(201).json({ ok: true });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

const onError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AccountError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  // Before the status check below: its status is Dodo's answer to us, not a mistake in the request.
  if (error instanceof APIError) {
    console.error("Dodo Payments:", error);
    res.status(502).json({ error: "We couldn’t reach our payment provider. Try again in a moment." });
    return;
  }
  if (error instanceof BadCursor) {
    res.status(400).json({ error: error.message });
    return;
  }
  const status = typeof error?.status === "number" ? error.status : 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? "Something went wrong on our side." : "Bad request" });
};
app.use(onError);

// Jobs: serve what's in the database, and refresh from the company boards in the background.
let importing = false;
let retry: NodeJS.Timeout | undefined;
/** Another import is reading boards right now: one started by hand (`npm run import`), or by a server that restarted. */
const importBusy = async () => (await prisma.board.count({ where: { lastCheckedAt: { gt: new Date(Date.now() - 2 * 60_000) } } })) > 0;
/** Imports cut off by a restart (in dev, every save in src) never finish: record them as interrupted. Only when none is running. */
const markInterrupted = () => prisma.importRun.updateMany({ where: { finishedAt: null }, data: { finishedAt: new Date(), error: "Interrupted: the server stopped before the import finished." } });
async function refresh() {
  if (importing) return;
  if (await importBusy()) {
    // After a restart this is only the last server's import, cut off moments ago: look again soon, not in an hour.
    console.log("Import skipped: another import is reading boards. Trying again in 3 minutes.");
    clearTimeout(retry);
    retry = setTimeout(refresh, 3 * 60_000);
    return;
  }
  importing = true;
  try {
    await markInterrupted();
    const result = await importJobs((line) => console.log(line));
    console.log(`Import done: ${result.jobsOpen} open jobs.`);
  } catch (error) {
    console.error("Job import failed, still serving the jobs already saved:", error);
  } finally {
    importing = false;
  }
}

await seedPlaces();
// One still running in another process keeps its row: it reads boards every few seconds.
if (!(await importBusy())) await markInterrupted();
const lastRun = await prisma.importRun.findFirst({ where: { error: null, finishedAt: { not: null } }, orderBy: { finishedAt: "desc" } });
const age = lastRun?.finishedAt ? Date.now() - lastRun.finishedAt.getTime() : Infinity;
if (REFRESH_HOURS > 0) {
  if (age > REFRESH_HOURS * 3_600_000) void refresh();
  setInterval(refresh, REFRESH_HOURS * 3_600_000);
}

// Once a day: startups on portfolio boards, Hacker News, Working Nomads and Himalayas, new boards in the latest crawls, and known
// boards due a recheck. Imports pick them up.
let discovering = false;
async function discover() {
  if (discovering) return;
  // Another discovery (such as `npm run discover`) is under way.
  const recent = await prisma.foundBoard.findFirst({ where: { checkedAt: { gt: new Date(Date.now() - 3_600_000) } } });
  if (recent) return;
  discovering = true;
  try {
    const log = (line: string) => console.log(`Discovery: ${line.trim()}`);
    // Startups first: investors' portfolio boards and Hacker News are quick; the crawls take hours.
    await discoverPortfolio(log).catch((error) => console.error("Portfolio discovery failed:", error));
    await discoverHackerNews(log).catch((error) => console.error("Hacker News discovery failed:", error));
    await discoverWorkingNomads(log).catch((error) => console.error("Working Nomads discovery failed:", error));
    await discoverRemjobs(log).catch((error) => console.error("remjobs discovery failed:", error));
    // Skipped without a key.
    if (process.env.HIMALAYAS_API_KEY) await discoverHimalayas(log).catch((error) => console.error("Himalayas discovery failed:", error));
    // Companies the name search found no board for: looked for on their own websites.
    await searchWebsites(log).catch((error) => console.error("Website search failed:", error));
    // Boards of companies whose name another one has: quick, and before the crawls, which take hours.
    await findNamesakes(log).catch((error) => console.error("Same names failed:", error));
    // An open list of boards, filtered: up to three hours a day until all are checked.
    await discoverAtsList(log).catch((error) => console.error("Board list failed:", error));
    for (const ats of DISCOVERABLE) await discoverBoards(ats, { crawls: 2, recheckDays: DISCOVER_EVERY_DAYS }, log);
  } catch (error) {
    console.error("Board discovery failed:", error);
  } finally {
    discovering = false;
  }
}
if (DISCOVER_EVERY_DAYS > 0) {
  setTimeout(discover, 10 * 60_000);
  setInterval(discover, 24 * 3_600_000);
}

await cleanUpDaily();

const open = await prisma.job.count({ where: shown() });
app.listen(PORT, (error) => {
  if (error) throw error;
  console.log(`API ready on http://localhost:${PORT} with ${open} open jobs`);
});
