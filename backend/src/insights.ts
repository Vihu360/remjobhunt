import { prisma } from "./db.ts";
import { Prisma } from "./generated/prisma/client.ts";
import { CATEGORIES, filters, SHOW_DAYS, SHOWN_SQL, type CategoryId } from "./jobs.ts";

/**
 * Numbers about the remote jobs shown now, for the pages search engines and AI assistants quote.
 * Only totals and medians leave here: never which companies or boards they come from.
 */

/** A median of fewer jobs says more about those jobs than about the market: pay is left out below this. */
export const MIN_SAMPLE = 20;

/** Yearly pay: the middle half of jobs is between `low` and `high`. */
export interface Pay {
  currency: string;
  low: number;
  median: number;
  high: number;
  /** Jobs it was worked out from. */
  jobs: number;
}

export interface Insight {
  jobs: number;
  companies: number;
  /** Jobs open to people in any country. */
  anywhere: number;
  /** Jobs that publish pay, in any currency. */
  paid: number;
  /** Of the jobs paid in US dollars; null for too few. */
  pay: Pay | null;
}

interface Row {
  jobs: number;
  companies: number;
  anywhere: number;
  paid: number;
  pay_jobs: number;
  pay: number[] | null;
}

/** The middle of a job's yearly range in US dollars. Out of reason, such as $175 million, is a typo in the listing: null. */
const USD_MIDDLE = Prisma.sql`CASE WHEN (j.salary_usd_year_min + j.salary_usd_year_max) / 2.0 BETWEEN 10000 AND 1000000 THEN (j.salary_usd_year_min + j.salary_usd_year_max) / 2.0 END`;

const NUMBERS = Prisma.sql`
  count(*)::int AS jobs, count(DISTINCT j.company_id)::int AS companies, count(*) FILTER (WHERE j.anywhere)::int AS anywhere,
  count(*) FILTER (WHERE j.salary_currency IS NOT NULL)::int AS paid, count(${USD_MIDDLE})::int AS pay_jobs,
  percentile_cont(ARRAY[0.25, 0.5, 0.75]::float8[]) WITHIN GROUP (ORDER BY (${USD_MIDDLE})::float8) AS pay`;

/** Rounded to the nearest 500: the numbers aren't more exact than that. */
const round = (n: number) => Math.round(n / 500) * 500;
export function payOf(jobs: number, quartiles: number[] | null, currency = "USD"): Pay | null {
  if (jobs < MIN_SAMPLE || !quartiles) return null;
  const [low, median, high] = quartiles.map(round);
  return { currency, low, median, high, jobs };
}

const toInsight = (row: Row): Insight => ({
  jobs: row.jobs, companies: row.companies, anywhere: row.anywhere, paid: row.paid, pay: payOf(row.pay_jobs, row.pay),
});

/** Forgets the answers, for tests. */
export const clearCached = () => cache.clear();
/** Each answer for half an hour: the numbers barely move between imports, and the pages are read by crawlers. */
const TTL_MS = 30 * 60_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();
export function cached<T>(key: string, read: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as Promise<T>;
  if (cache.size >= 1000) cache.clear();
  const value = read();
  // A failed read isn't kept.
  value.catch(() => cache.delete(key));
  cache.set(key, { at: Date.now(), value });
  return value;
}

export interface InsightQuery {
  category?: CategoryId;
  country?: string[];
  anywhere?: boolean;
}

/** The numbers for one page of remote jobs: a type of work, a place, or both. Same filters as the job list. */
export function insight({ category, country, anywhere }: InsightQuery) {
  return cached(JSON.stringify([category, country, anywhere]), async () => {
    const where = filters({ country, anywhere, workplace: ["remote"], sort: "newest", limit: 1 }, null);
    if (category) where.push(Prisma.sql`j.category = ${category}::"Category"`);
    const [row] = await prisma.$queryRaw<Row[]>`SELECT ${NUMBERS} FROM jobs j WHERE ${Prisma.join(where, " AND ")}`;
    return { days: SHOW_DAYS, ...toInsight(row) };
  });
}

/** Every remote job shown, by type of work, country and experience. */
export function report() {
  return cached("report", async () => {
    const remote = Prisma.sql`${SHOWN_SQL} AND j.workplace = 'remote'`;
    const [[all], roles, countries, localPay, experience] = await Promise.all([
      prisma.$queryRaw<Row[]>`SELECT ${NUMBERS} FROM jobs j WHERE ${remote}`,
      prisma.$queryRaw<(Row & { id: CategoryId })[]>`
        SELECT j.category::text AS id, ${NUMBERS} FROM jobs j WHERE ${remote} GROUP BY 1 ORDER BY count(*) DESC, 1`,
      prisma.$queryRaw<{ code: string; jobs: number; companies: number; paid: number }[]>`
        SELECT c.code, count(*)::int AS jobs, count(DISTINCT j.company_id)::int AS companies,
               count(*) FILTER (WHERE j.salary_currency IS NOT NULL)::int AS paid
        FROM jobs j, unnest(j.countries) AS c(code)
        -- Georgia, the US state, is still read as the country in some locations.
        WHERE ${remote} AND c.code <> 'GE' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 20`,
      // What companies pay in a country: jobs hiring only there, in the currency most of them use. Yearly pay only,
      // but for US dollars, which are already worked out by the year.
      prisma.$queryRaw<{ code: string; currency: string; jobs: number; pay: number[] }[]>`
        SELECT DISTINCT ON (code) code, currency, jobs, pay FROM (
          SELECT code, currency, count(*)::int AS jobs,
                 percentile_cont(ARRAY[0.25, 0.5, 0.75]::float8[]) WITHIN GROUP (ORDER BY middle::float8) AS pay
          FROM (
            SELECT j.countries[1] AS code, j.salary_currency::text AS currency,
                   CASE WHEN j.salary_currency = 'USD' THEN ${USD_MIDDLE}
                        WHEN j.salary_period = 'year' THEN (j.salary_min + j.salary_max) / 2 END AS middle
            FROM jobs j WHERE ${remote} AND cardinality(j.countries) = 1 AND j.salary_currency IS NOT NULL
          ) paid WHERE middle IS NOT NULL GROUP BY 1, 2
        ) ranked WHERE jobs >= ${MIN_SAMPLE} ORDER BY code, jobs DESC`,
      prisma.$queryRaw<{ entry: number; middle: number; senior: number; stated: number }[]>`
        SELECT count(*) FILTER (WHERE j.experience_years <= 1)::int AS entry,
               count(*) FILTER (WHERE j.experience_years BETWEEN 2 AND 4)::int AS middle,
               count(*) FILTER (WHERE j.experience_years >= 5)::int AS senior,
               count(j.experience_years)::int AS stated
        FROM jobs j WHERE ${remote}`,
    ]);
    const payIn = new Map(localPay.map((p) => [p.code, payOf(p.jobs, p.pay, p.currency)]));
    return {
      /** When the numbers were worked out. */
      at: new Date().toISOString(),
      days: SHOW_DAYS,
      minSample: MIN_SAMPLE,
      all: toInsight(all),
      // "Other" is no type of work anyone looks up.
      roles: roles.filter((r) => r.id !== "other").map((r) => ({ id: r.id, label: CATEGORIES.find((c) => c.id === r.id)!.label, ...toInsight(r) })),
      countries: countries.map((c) => ({ ...c, pay: payIn.get(c.code) ?? null })),
      experience: experience[0],
    };
  });
}
