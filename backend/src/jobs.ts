import { logoPath } from "./company-logo.ts";
import { prisma } from "./db.ts";
import { findJobs, jobAddress } from "./job-address.ts";
import { gate } from "./limits.ts";
import { remember } from "./remember.ts";
import { Prisma } from "./generated/prisma/client.ts";
import { citiesOf, COUNTRIES, parseLocation, regionsOf, type Region } from "./geo.ts";

export const CATEGORIES = [
  { id: "engineering", label: "Software engineering" },
  { id: "data", label: "Data and AI" },
  { id: "design", label: "Design" },
  { id: "product", label: "Product" },
  { id: "marketing", label: "Marketing" },
  { id: "sales", label: "Sales" },
  { id: "support", label: "Customer support" },
  { id: "operations", label: "Operations" },
  { id: "finance", label: "Finance & legal" },
  { id: "people", label: "People & recruiting" },
  { id: "healthcare", label: "Healthcare" },
  { id: "education", label: "Education" },
  { id: "hospitality", label: "Hospitality & food" },
  { id: "retail", label: "Retail & personal care" },
  { id: "logistics", label: "Driving & logistics" },
  { id: "hardware", label: "Engineering (non-software)" },
  { id: "science", label: "Science & research" },
  { id: "manufacturing", label: "Manufacturing & production" },
  { id: "trades", label: "Skilled trades & maintenance" },
  { id: "security", label: "Security & public safety" },
  { id: "realestate", label: "Real estate" },
  { id: "other", label: "Other" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export interface Salary {
  min: number;
  max: number;
  currency: string;
  period: "year" | "month" | "hour";
}

export interface Job {
  id: string;
  title: string;
  company: string;
  /** The hiring system the job came from. Never sent out. */
  source:
    | "greenhouse" | "ashby" | "lever" | "bamboohr" | "workday" | "workable" | "smartrecruiters" | "personio" | "recruitee" | "breezy" | "rippling" | "gem" | "teamtailor" | "pinpoint" | "oracle" | "keka" | "zoho" | "hibob" | "jazzhr" | "paylocity" | "website"
    | "wellfound" | "weworkremotely" | "ycombinator" | "remoteok" | "nextleap" | "remjobs" | "himalayas";
  category: CategoryId;
  type: string | null;
  salary: Salary | null;
  /** Where the person hired may live, in the company's words. */
  hiresIn: string;
  /** The company's own application page. */
  applyUrl: string;
  postedAt: string;
  /** Team time zone and core hours, when known. Company boards don't publish these. */
  teamZone: string | null;
  coreHours: { start: number; end: number } | null;
}

/** Remote, hybrid (some days at an office) or on-site. */
export type Workplace = "remote" | "hybrid" | "onsite";

/** A job as the API lists it: plus what we read from its location. Its id is its public one: see job-address.ts. */
export interface ListedJob extends Omit<Job, "source"> {
  workplace: Workplace;
  internship: boolean;
  /** Fewest years of experience asked for; 0 when none are needed, null when the job doesn't say. */
  experienceYears: number | null;
  /** Where the site finds the company's logo, if we found one. */
  companyLogo: string | null;
  /** The company's page: /companies/<slug>. */
  companySlug: string;
  anywhere: boolean;
  /** Cities hiresIn names, as far as we can read them. */
  cities: string[];
  countries: string[];
  regions: string[];
}

export type Sort = "newest" | "pay";

/** Ranges of the fewest years a job asks for: [from, to], or null for jobs that don't say. */
export const EXPERIENCE = { "0-1": [0, 1], "2-4": [2, 4], "5-7": [5, 7], "8": [8, 99], unstated: null } as const;
export type Experience = keyof typeof EXPERIENCE;

/** Narrower kinds of work inside a category, told apart by the words in a job's title. */
export const TOPICS = {
  legal: Prisma.sql`j.category = 'finance' AND j.title ~* '\\m(legal|counsel|attorney|lawyer|paralegal|solicitor|litigation)\\M'`,
} as const;
export type Topic = keyof typeof TOPICS;

/** How recently a job was posted on its board. */
export const POSTED_WITHIN = { "2h": "2 hours", "24h": "24 hours", "7d": "7 days" } as const;

/** Jobs posted longer ago than this aren't shown: they stay saved, and show again if the company reposts them. */
export const SHOW_DAYS = Number(process.env.SHOW_DAYS ?? 15);
/** Open, not a duplicate, and posted within SHOW_DAYS: a job the site shows. */
export const shown = () => ({ closedAt: null, duplicateOfId: null, postedAt: { gte: new Date(Date.now() - SHOW_DAYS * 86_400_000) } });
export const SHOWN_SQL = Prisma.sql`j.closed_at IS NULL AND j.duplicate_of IS NULL AND j.posted_at >= now() - make_interval(days => ${SHOW_DAYS})`;
export type PostedWithin = keyof typeof POSTED_WITHIN;

export interface JobQuery {
  q?: string;
  category?: CategoryId;
  /** One company's jobs only, by its slug. */
  company?: string;
  /** ISO countries: jobs that name one or a region containing one (with `anywhere`, worldwide jobs as well). */
  country?: string[];
  /** Jobs in one city: its country code and slug, "GB-london". "GB-none": jobs that name the country but none of its cities. */
  city?: string;
  /** Jobs with no country or region limit: alone, only those; with `country`, those as well. */
  anywhere?: boolean;
  /** Only remote, hybrid or on-site jobs. All of them without it. */
  workplace?: Workplace[];
  /** Only internships, or only jobs that aren't. Both without it. */
  kind?: "job" | "internship";
  /** Jobs asking for this much experience, any of the ranges given. */
  experience?: Experience[];
  /** One narrower kind of work: "legal". */
  topic?: Topic;
  /** Lowest top of the yearly pay range, in US dollars. */
  minPay?: number;
  /** Posted on its board within this long. */
  posted?: PostedWithin;
  sort: Sort;
  limit: number;
  cursor?: string;
  /** Rows to skip, for numbered pages. Ignored with a cursor. */
  offset?: number;
}

const LIST_COLUMNS = Prisma.sql`
  j.id AS row_id, j.title, j.company_name, j.category::text AS category,
  c.logo_url AS company_logo, c.slug AS company_slug, j.employment_type, coalesce(j.company_apply_url, j.apply_url) AS apply_url, j.workplace::text AS workplace, j.internship, j.experience_years, j.location_text, j.anywhere, j.countries, j.regions,
  j.salary_min::float8 AS salary_min, j.salary_max::float8 AS salary_max, j.salary_currency,
  j.salary_period::text AS salary_period, j.team_zone, j.core_start::float8 AS core_start,
  j.core_end::float8 AS core_end, j.posted_at`;

interface JobRow {
  row_id: bigint;
  title: string;
  company_name: string;
  category: CategoryId;
  employment_type: string | null;
  apply_url: string;
  company_logo: string | null;
  company_slug: string;
  workplace: Workplace;
  internship: boolean;
  experience_years: number | null;
  location_text: string;
  anywhere: boolean;
  countries: string[];
  regions: string[];
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: Salary["period"] | null;
  team_zone: string | null;
  core_start: number | null;
  core_end: number | null;
  posted_at: Date;
}

function toJob(row: JobRow): ListedJob {
  return {
    id: jobAddress({ id: row.row_id, title: row.title, companyName: row.company_name }),
    title: row.title,
    company: row.company_name,
    category: row.category,
    type: row.employment_type,
    salary: row.salary_currency
      ? { min: row.salary_min!, max: row.salary_max!, currency: row.salary_currency, period: row.salary_period! }
      : null,
    hiresIn: row.location_text,
    applyUrl: row.apply_url,
    postedAt: row.posted_at.toISOString(),
    teamZone: row.team_zone,
    coreHours: row.core_start === null ? null : { start: row.core_start, end: row.core_end! },
    workplace: row.workplace,
    internship: row.internship,
    experienceYears: row.experience_years,
    companyLogo: logoPath(row.company_slug, row.company_logo),
    companySlug: row.company_slug,
    anywhere: row.anywhere,
    cities: citiesOf(row.location_text),
    countries: row.countries,
    regions: row.regions,
  };
}

/** A search's words: lowercase letters and digits, at most eight. */
const searchWords = (q: string) => (q.toLowerCase().normalize("NFKD").match(/[a-z0-9]+/g) ?? []).slice(0, 8);

/** Words that read as places but in a search more likely mean something else. */
const NOT_PLACES = new Set(["na", "sea", "cet", "cest", "jordan", "chad", "jersey"]);

export interface SearchParts {
  /** The words left to search for in the jobs' text. */
  text: string[];
  countries: string[];
  regions: Region[];
  /** "remote": remote jobs only. */
  remote: boolean;
  /** "worldwide", "anywhere": jobs open to people anywhere. */
  worldwide: boolean;
}

const samePlaces = (a: ReturnType<typeof parseLocation>, b: ReturnType<typeof parseLocation>) =>
  a.countries.join() === b.countries.join() && a.regions.join() === b.regions.join();

/**
 * A search split into where and what: "sales germany" is sales jobs in Germany, "remote designer europe"
 * remote design jobs in Europe. Places are read where the job is, not in its description, which names
 * places for every other reason. A phrase is a place only when all of it is ("new york", "south africa"),
 * so "product manager london" keeps "product manager" as text.
 */
export function splitSearch(q: string): SearchParts {
  const words = searchWords(q);
  const parts: SearchParts = { text: [], countries: [], regions: [], remote: false, worldwide: false };
  for (let i = 0; i < words.length;) {
    let used = 0;
    for (let n = Math.min(3, words.length - i); n >= 1 && !used; n--) {
      const phrase = words.slice(i, i + n);
      const text = phrase.join(" ");
      if (n === 1) {
        if (NOT_PLACES.has(text)) break;
        if (text === "remote") { parts.remote = true; used = 1; break; }
        if (["worldwide", "anywhere", "global"].includes(text)) { parts.worldwide = true; used = 1; break; }
        if (text === "us" || text === "usa") { parts.countries.push("US"); used = 1; break; }
      }
      const place = parseLocation(text);
      if (!place.countries.length && !place.regions.length) continue;
      // Every word counts: without its first or last word, a longer phrase must name a different place.
      if (n > 1 && (samePlaces(place, parseLocation(phrase.slice(1).join(" "))) || samePlaces(place, parseLocation(phrase.slice(0, -1).join(" "))))) continue;
      parts.countries.push(...place.countries);
      parts.regions.push(...place.regions);
      used = n;
    }
    if (used) i += used;
    else parts.text.push(words[i++]);
  }
  parts.countries = [...new Set(parts.countries)];
  parts.regions = [...new Set(parts.regions)];
  return parts;
}

/** A region and the larger ones around it: a search for Europe finds EMEA jobs too. */
function regionsAround(region: Region): Region[] {
  const members = COUNTRIES.filter((c) => regionsOf(c.code).includes(region)).map((c) => c.code);
  return members.length ? (regionsOf(members[0]).filter((r) => members.every((code) => regionsOf(code).includes(r)))) : [region];
}

/** The place words of a search as conditions on where the job is. */
function placeFilters({ countries, regions, remote, worldwide }: SearchParts) {
  const where: Prisma.Sql[] = [];
  if (countries.length || regions.length) {
    const inRegions = COUNTRIES.filter((c) => regions.some((r) => regionsOf(c.code).includes(r))).map((c) => c.code);
    const codes = [...new Set([...countries, ...inRegions])];
    const around = [...new Set([...countries.flatMap(regionsOf), ...regions.flatMap(regionsAround)])];
    where.push(Prisma.sql`(j.countries && ${codes}::text[] OR j.regions && ${around}::text[])`);
  }
  if (remote) where.push(Prisma.sql`j.workplace = 'remote'`);
  if (worldwide) where.push(Prisma.sql`j.anywhere`);
  return where;
}

/**
 * Search text to prefix queries: "front eng" finds "Frontend Engineer". `words` asks for every word, in any
 * order; `phrase`, with several words, for them to follow one another.
 */
export function toTsQueries(q: string) {
  const words = searchWords(q).map((w) => `${w}:*`);
  return words.length ? { words: words.join(" & "), phrase: words.length > 1 ? words.join(" <-> ") : null } : null;
}

/** The words of a job's title and company, and of those and its location. Indexed: see the title_search migration. */
const NAMED_SQL = Prisma.sql`(to_tsvector('english'::regconfig, j.title) || to_tsvector('simple'::regconfig, j.company_name))`;
const PLACED_SQL = Prisma.sql`(to_tsvector('english'::regconfig, j.title) || to_tsvector('simple'::regconfig, j.company_name) || to_tsvector('simple'::regconfig, j.location_text))`;

/**
 * The jobs a search's words find, as the tables `found` and `named`, for a query to start WITH.
 *
 * One word may be anywhere in the job, description included, so skills are found. Several words must all be in
 * the title, company or location, or follow one another in the text: "video editor" finds a description asking
 * for a video editor, not one that says "video" in one paragraph and "editor" in another.
 * `named` has the jobs with every word in the title or company: those are listed first.
 *
 * Written so that Postgres finds the words in indexes. Reading `j.search` itself is slow: it's large and stored
 * apart from the row. Only a phrase needs it, so that's checked last, on shown jobs with all its words.
 */
function searchTables({ words, phrase }: { words: string; phrase: string | null }) {
  // IS TRUE keeps the date from being looked up in an index: Postgres would then read the vector of every recent
  // job. A plain date, unlike now(), is cheap enough to be checked before the vector when no word index is used.
  const since = new Date(Date.now() - SHOW_DAYS * 86_400_000);
  const recent = Prisma.sql`j.closed_at IS NULL AND j.duplicate_of IS NULL AND (j.posted_at >= ${since}::timestamptz) IS TRUE`;
  const all = Prisma.sql`to_tsquery('english', ${words})`;
  const found = phrase
    ? Prisma.sql`
      SELECT j.id FROM jobs j WHERE ${recent} AND ${PLACED_SQL} @@ ${all}
      UNION
      SELECT id FROM (SELECT j.id, j.search FROM jobs j WHERE ${recent} AND j.search @@ ${all} OFFSET 0) near
      WHERE near.search @@ to_tsquery('english', ${phrase})`
    : Prisma.sql`SELECT j.id FROM jobs j WHERE ${recent} AND j.search @@ ${all}`;
  return Prisma.sql`WITH found AS MATERIALIZED (${found}),
    named AS MATERIALIZED (SELECT j.id FROM jobs j WHERE j.closed_at IS NULL AND ${NAMED_SQL} @@ ${all})`;
}

/**
 * Runs a query that starts with searchTables. Postgres doesn't count the cost of reading search vectors, so for
 * common words it would rather read the whole table: these settings, for this query only, keep it on the indexes.
 */
async function queryWithIndexes<T>(query: Prisma.Sql) {
  const [, rows] = await prisma.$transaction([
    prisma.$queryRaw`SELECT set_config('enable_seqscan', 'off', true), set_config('random_page_cost', '1.1', true)`,
    prisma.$queryRaw<T[]>(query),
  ], { maxWait: 10_000, timeout: 20_000 });
  return rows;
}

// Cursors are opaque to clients: the sort, the last row's sort value and its id, and for a search
// whether the row's title or company matched (those come first).
interface Cursor { s: Sort; v: string | number; id: number; t?: 0 | 1 }
const encodeCursor = (c: Cursor) => Buffer.from(JSON.stringify(c)).toString("base64url");
export class BadCursor extends Error {}
function decodeCursor(text: string, sort: Sort): Cursor {
  try {
    const c = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
    const valid = sort === "pay" ? Number.isSafeInteger(c?.v) : typeof c?.v === "string" && Number.isFinite(Date.parse(c.v));
    if (c?.s === sort && Number.isSafeInteger(c.id) && valid && (c.t === undefined || c.t === 0 || c.t === 1)) return c;
  } catch {
    // Falls through to the error below.
  }
  throw new BadCursor("This cursor is not valid for this sort. Start again without one.");
}

/** Filters shared by the list and its counts, but for the search's words. Category is separate so counts can ignore it. */
export function filters(query: JobQuery, search: SearchParts | null) {
  // Open jobs, one of each: duplicates of another listing are hidden.
  const where = [SHOWN_SQL];
  if (search) where.push(...placeFilters(search));
  if (query.company) where.push(Prisma.sql`j.company_id = (SELECT id FROM companies WHERE slug = ${query.company})`);
  if (query.city) {
    const [country, slug] = [query.city.slice(0, 2), query.city.slice(3)];
    where.push(slug === "none"
      ? Prisma.sql`j.countries && ${[country]}::text[] AND NOT EXISTS (
          SELECT 1 FROM job_cities jc JOIN cities ci ON ci.id = jc.city_id WHERE jc.job_id = j.id AND ci.country_code = ${country})`
      : Prisma.sql`j.id IN (SELECT jc.job_id FROM job_cities jc JOIN cities ci ON ci.id = jc.city_id
          WHERE ci.country_code = ${country} AND ci.slug = ${slug})`);
  }
  if (query.country?.length) {
    // Jobs aimed at any of the countries: naming one or a region one is in. Worldwide ones only when asked for too.
    const regions = [...new Set(query.country.flatMap(regionsOf))];
    const there = Prisma.sql`j.countries && ${query.country}::text[] OR j.regions && ${regions}::text[]`;
    where.push(query.anywhere ? Prisma.sql`(j.anywhere OR ${there})` : Prisma.sql`(${there})`);
  } else if (query.anywhere) where.push(Prisma.sql`j.anywhere`);
  if (query.workplace?.length) where.push(Prisma.sql`j.workplace::text = ANY (${query.workplace}::text[])`);
  if (query.kind) where.push(query.kind === "internship" ? Prisma.sql`j.internship` : Prisma.sql`NOT j.internship`);
  if (query.experience?.length) {
    const any = query.experience.map((id) => {
      const range = EXPERIENCE[id];
      return range ? Prisma.sql`j.experience_years BETWEEN ${range[0]} AND ${range[1]}` : Prisma.sql`j.experience_years IS NULL`;
    });
    where.push(Prisma.sql`(${Prisma.join(any, " OR ")})`);
  }
  if (query.topic) where.push(Prisma.sql`(${TOPICS[query.topic]})`);
  if (query.minPay) where.push(Prisma.sql`j.salary_usd_year_max >= ${query.minPay}`);
  if (query.posted) where.push(Prisma.sql`j.posted_at >= now() - ${POSTED_WITHIN[query.posted]}::interval`);
  return where;
}

const and = (parts: Prisma.Sql[]) => Prisma.join(parts, " AND ");

/**
 * Each search's results, renewed after a minute, so paging and repeating a search don't run it again.
 */
const KEPT = { fresh: 60_000, keep: 30 * 60_000, max: 500 };
const searchCache = remember<Awaited<ReturnType<typeof runSearch>>>({ name: "job-lists", ...KEPT });
/** Jobs of one type of work; null is all of them. */
type CategoryCount = { category: CategoryId | null; n: number };
const countCache = remember<CategoryCount[]>({ name: "counts", ...KEPT });

/** Each new search asks the database twice, and it has 10 connections for everything: three at a time leaves room for the rest. */
const inTurn = gate(3, 60);
export const searchJobs = (query: JobQuery) => searchCache.get(JSON.stringify(query), () => inTurn(() => runSearch(query)));

async function runSearch(query: JobQuery) {
  const search = query.q ? splitSearch(query.q) : null;
  const where = filters(query, search);
  const words = search && toTsQueries(search.text.join(" "));
  const tables = words ? searchTables(words) : Prisma.empty;
  const jobs = words ? Prisma.sql`found JOIN jobs j ON j.id = found.id` : Prisma.sql`jobs j`;
  const run = <T>(sql: Prisma.Sql) => words ? queryWithIndexes<T>(sql) : prisma.$queryRaw<T[]>(sql);
  // 1 when the title or company has every searched word, else 0; the same for every row without a search.
  // (Only ordered on with a search: a bare 0 in ORDER BY would mean "column 0" to Postgres.)
  const nameMatch = words ? Prisma.sql`(j.id IN (SELECT id FROM named))::int` : Prisma.sql`0`;

  // Counts per type of work for the same filters, before the category is applied.
  // Run alongside the page's query: each reads the same rows. Every page of a search shares its counts.
  const { offset: _o, cursor: _c, limit: _l, category: _g, sort: _s, ...counted } = query;
  // Built now: `where` gets more conditions below.
  const countSql = Prisma.sql`${tables}
    SELECT j.category::text AS category, count(*)::int AS n
    FROM ${jobs} WHERE ${and([...where])} GROUP BY GROUPING SETS ((j.category), ())`;
  const counting = countCache.get(JSON.stringify(counted), () => run<CategoryCount>(countSql));

  if (query.category) where.push(Prisma.sql`j.category = ${query.category}::"Category"`);
  const sortValue = query.sort === "pay" ? Prisma.sql`j.pay_sort` : Prisma.sql`j.posted_at`;
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor, query.sort);
    const value = query.sort === "pay" ? Prisma.sql`${cursor.v}::int` : Prisma.sql`${cursor.v}::timestamptz`;
    where.push(words
      ? Prisma.sql`(${nameMatch}, ${sortValue}, j.id) < (${cursor.t ?? 0}, ${value}, ${cursor.id}::bigint)`
      : Prisma.sql`(${sortValue}, j.id) < (${value}, ${cursor.id}::bigint)`);
  }

  const rows = await run<JobRow & { sort_value: number | Date; name_match: number }>(Prisma.sql`${tables}
    SELECT ${LIST_COLUMNS}, ${sortValue} AS sort_value, ${nameMatch} AS name_match
    FROM ${jobs} LEFT JOIN companies c ON c.id = j.company_id
    WHERE ${and(where)}
    ORDER BY ${words ? Prisma.sql`${nameMatch} DESC,` : Prisma.empty} ${sortValue} DESC, j.id DESC
    LIMIT ${query.limit + 1}
    OFFSET ${query.cursor ? 0 : (query.offset ?? 0)}`);
  const byCategory = new Map((await counting).map((r) => [r.category, r]));

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const total = byCategory.get(null)?.n ?? 0;
  const matching = byCategory.get(query.category ?? null);

  return {
    total,
    categories: CATEGORIES.map((c) => ({ ...c, count: byCategory.get(c.id)?.n ?? 0 })),
    matching: matching?.n ?? 0,
    jobs: page.map(toJob),
    nextCursor: rows.length > query.limit && last
      ? encodeCursor({
          s: query.sort,
          v: last.sort_value instanceof Date ? last.sort_value.toISOString() : last.sort_value,
          id: Number(last.row_id),
          ...(words && { t: last.name_match ? 1 : 0 }),
        })
      : null,
  };
}

/** Jobs by id, for a list of saved ones, each with the id it was asked for by. Closed and old jobs are included, with `open` false: they have no page any more. */
export async function jobsById(publicIds: string[]) {
  const found = await findJobs(publicIds);
  if (!found.size) return [];
  const rows = await prisma.$queryRaw<(JobRow & { open: boolean })[]>`
    SELECT ${LIST_COLUMNS}, (${SHOWN_SQL}) AS open
    FROM jobs j LEFT JOIN companies c ON c.id = j.company_id
    WHERE j.id = ANY (${[...found.values()].map((job) => job.id)}::bigint[])`;
  const byRow = new Map(rows.map((row) => [row.row_id, row]));
  return [...found].flatMap(([id, job]) => {
    const row = byRow.get(job.id);
    return row ? [{ ...toJob(row), id, open: row.open }] : [];
  });
}

/** When jobs were last imported, and how many companies we follow, hiring now or not. Cached briefly: it changes only on import. */
let summaryCache: { at: number; value: { updatedAt: string | null; companies: number } } | null = null;
export async function summary() {
  if (summaryCache && Date.now() - summaryCache.at < 60_000) return summaryCache.value;
  const [lastRun, companies] = await Promise.all([
    prisma.importRun.findFirst({ where: { error: null, finishedAt: { not: null } }, orderBy: { finishedAt: "desc" } }),
    prisma.company.count(),
  ]);
  const value = { updatedAt: lastRun?.finishedAt?.toISOString() ?? null, companies };
  summaryCache = { at: Date.now(), value };
  return value;
}

/** Title words that say nothing about the work: left out when looking for similar jobs. */
const LEVEL_WORDS = new Set(["senior", "sr", "junior", "jr", "lead", "staff", "principal", "head", "associate", "assistant", "intern", "i", "ii", "iii", "iv", "the", "and", "for", "with", "remote", "hybrid", "full", "part", "time", "contract", "m", "f", "d", "w", "x", "all", "genders"]);

/**
 * Up to six open jobs like this one at other companies: same type of work, ranked by how many of
 * its title's words they share, then the same workplace, then the newest.
 */
async function similarJobs(row: JobRow & { company_id: bigint }) {
  const words = [...new Set((row.title.toLowerCase().normalize("NFKD").match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !LEVEL_WORDS.has(w)))].slice(0, 8);
  const query = words.length ? words.map((w) => `${w}:*`).join(" | ") : null;
  const rows = await prisma.$queryRaw<JobRow[]>`
    SELECT ${LIST_COLUMNS} FROM jobs j LEFT JOIN companies c ON c.id = j.company_id
    WHERE ${SHOWN_SQL} AND j.company_id <> ${row.company_id} AND j.category = ${row.category}::"Category"
      ${query ? Prisma.sql`AND to_tsvector('simple', j.title) @@ to_tsquery('simple', ${query})` : Prisma.empty}
    ORDER BY ${query ? Prisma.sql`ts_rank(to_tsvector('simple', j.title), to_tsquery('simple', ${query})) DESC,` : Prisma.empty}
      (j.workplace::text = ${row.workplace}) DESC, j.posted_at DESC
    LIMIT 18`;
  // One of each company and title: the same role in two cities would read as a repeat here.
  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = `${r.company_name}|${r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
    return !seen.has(key) && seen.add(key);
  }).slice(0, 6).map(toJob);
}

/** Hiring posts and profiles of founders, picked by hand, by company name. Premium, so they live here and not in the site's code. */
const FOUNDER_POSTS: Record<string, { name: string; label: string; href: string }[]> = {
  "Massive Rocket": [{
    name: "Thierry Sequeira",
    label: "Founder’s hiring post on LinkedIn",
    href: "https://www.linkedin.com/posts/thierrysequeira_our-team-is-hiring-10-new-people-the-summer-activity-7474769494993928192-Xh1o",
  }],
  Samsara: [{
    name: "Sanjit Biswas and John Bicket",
    label: "Co-founder profiles at Samsara",
    href: "https://investors.samsara.com/governance/executive-management/default.aspx",
  }],
};

/**
 * The opening of a description, which everyone sees: up to 400 characters and at most 40% of it, cut
 * between words. The whole of it is premium.
 */
export function opening(description: string): string[] {
  const room = Math.min(400, Math.floor(description.length * 0.4));
  if (!room) return [];
  const cut = description.slice(0, room + 1).replace(/\s+\S*$/, "").slice(0, room).replace(/[\s,;:.•–-]+$/, "");
  return cut ? `${cut}…`.split("\n") : [];
}

/** One job with its description, plus what the job page links to next. Jobs not shown on the site aren't returned. */
export async function getJob(publicId: string) {
  const id = (await findJobs([publicId])).get(publicId)?.id;
  if (id === undefined) return null;
  const rows = await prisma.$queryRaw<(JobRow & { description: string; company_id: bigint })[]>`
    SELECT ${LIST_COLUMNS}, j.description, j.company_id FROM jobs j
      LEFT JOIN companies c ON c.id = j.company_id
    WHERE j.id = ${id} AND ${SHOWN_SQL}`;
  const row = rows[0];
  if (!row) return null;

  const open = shown();
  const [roles, companyJobs, categoryJobs, similar, founders, contacts] = await Promise.all([
    prisma.job.findMany({
      where: { ...open, companyId: row.company_id, id: { not: id } },
      orderBy: { postedAt: "desc" },
      take: 4,
      select: { id: true, title: true, companyName: true, locationText: true },
    }),
    prisma.job.count({ where: { ...open, companyId: row.company_id } }),
    prisma.job.count({ where: { ...open, category: row.category } }),
    similarJobs(row),
    prisma.founder.findMany({ where: { companyId: row.company_id }, orderBy: { position: "asc" } }),
    prisma.hiringContact.findMany({ where: { companyId: row.company_id }, orderBy: { id: "asc" }, take: 6 }),
  ]);

  return {
    ...toJob(row),
    description: opening(row.description),
    fullDescription: row.description ? row.description.split("\n") : [],
    founders: founders.map((f) => ({
      name: f.name, title: f.title, linkedinUrl: f.linkedinUrl, twitterUrl: f.twitterUrl, source: f.source, sourceUrl: f.sourceUrl,
    })),
    founderPosts: Object.hasOwn(FOUNDER_POSTS, row.company_name) ? FOUNDER_POSTS[row.company_name] : [],
    hiringContacts: contacts.map((c) => ({ kind: c.kind, value: c.value, context: c.context })),
    related: {
      companyJobs,
      companyRoles: roles.map((r) => ({ id: jobAddress(r), title: r.title, hiresIn: r.locationText })),
      categoryJobs,
      similar,
    },
  };
}

export interface CountryCount {
  code: string;
  name: string;
  regions: string[];
  /** Open jobs that name the country. */
  listed: number;
  /** Open jobs aimed at the country: naming it or a region it's in. Worldwide ones are not counted. */
  eligible: number;
}

/**
 * Every country with its job counts. Renewed after ten minutes. The jobs are first grouped by where they hire, which
 * leaves under a thousand places to match with countries: matching every job with every country took seven seconds.
 */
const countriesCache = remember<CountryCount[]>({ name: "countries", fresh: 600_000, keep: 3 * 3_600_000, max: 1 });
export const countriesWithJobs = () => countriesCache.get("all", () => prisma.$queryRaw<CountryCount[]>`
    WITH places AS MATERIALIZED (
      SELECT j.countries, j.regions, count(*) AS n FROM jobs j WHERE ${SHOWN_SQL} GROUP BY j.countries, j.regions
    )
    SELECT c.code, c.name, c.regions,
           coalesce(sum(p.n) FILTER (WHERE c.code = ANY (p.countries)), 0)::int AS listed,
           coalesce(sum(p.n), 0)::int AS eligible
    FROM countries c
    LEFT JOIN places p ON c.code = ANY (p.countries) OR p.regions && c.regions
    GROUP BY c.code ORDER BY c.name`);

/** After an import: answers are worked out again, each given as it was until then. */
export function outdateCaches() {
  searchCache.outdate();
  countCache.outdate();
  countriesCache.outdate();
  summaryCache = null;
}

/** Forgets the answers, for tests. */
export function clearCaches() {
  searchCache.clear();
  countCache.clear();
  countriesCache.clear();
  summaryCache = null;
}

/** Jobs in one sitemap file: under Google's limit of 50,000 URLs a file. */
export const SITEMAP_SIZE = 40_000;

/** How many sitemap files the shown jobs fill. */
export async function sitemapSummary() {
  return { jobFiles: Math.max(1, Math.ceil(await prisma.job.count({ where: shown() }) / SITEMAP_SIZE)) };
}

/** One sitemap file's jobs, from 0, in a stable order so each job stays in the same file between reads. */
export async function sitemapJobs(file: number) {
  const rows = await prisma.job.findMany({
    where: shown(), select: { id: true, title: true, companyName: true, postedAt: true }, orderBy: { id: "asc" },
    skip: file * SITEMAP_SIZE, take: SITEMAP_SIZE,
  });
  return rows.map((r) => ({ id: jobAddress(r), lastModified: r.postedAt.toISOString() }));
}
