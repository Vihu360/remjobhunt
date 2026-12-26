import { prisma } from "./db.ts";
import { Prisma } from "./generated/prisma/client.ts";
import { CATEGORIES, SHOWN_SQL, type CategoryId, type Workplace } from "./jobs.ts";
import { remember } from "./remember.ts";

/** Every company we follow, with the jobs the site shows, for the company directory and each company's page. */

export const COMPANY_SORTS = ["jobs", "newest", "name"] as const;
export type CompanySort = (typeof COMPANY_SORTS)[number];

export interface CompanyQuery {
  q?: string;
  /** Only companies with open jobs of this type. */
  category?: CategoryId;
  sort: CompanySort;
  limit: number;
  offset: number;
}

export interface ListedCompany {
  slug: string;
  name: string;
  logo: string | null;
  /** The first lines of what the company says it does, or null when none was found. */
  description: string | null;
  /** Jobs the site shows: 0 for a company with no recent openings. */
  jobs: number;
  /** Its types of work, most jobs first. */
  categories: CategoryId[];
  workplaces: Workplace[];
  /** Some of its jobs are open to people anywhere. */
  anywhere: boolean;
  /** Null without jobs. */
  latestPostedAt: string | null;
}

interface CompanyRow {
  slug: string;
  name: string;
  logo: string | null;
  description: string | null;
  jobs: number;
  categories: CategoryId[];
  workplaces: Workplace[];
  anywhere: boolean;
  latest: Date | null;
}

/** Letters, digits and spaces only, so the search can't carry LIKE wildcards. */
const searchText = (q: string) => q.normalize("NFKC").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();

const ORDER: Record<CompanySort, Prisma.Sql> = {
  jobs: Prisma.sql`o.jobs DESC NULLS LAST, lower(c.name), c.id`,
  newest: Prisma.sql`o.latest DESC NULLS LAST, lower(c.name), c.id`,
  name: Prisma.sql`lower(c.name), c.id`,
};

/** Each page of the directory: it reads every job shown, and changes little between imports. */
const pages = remember<Awaited<ReturnType<typeof readCompanies>>>({ name: "companies", fresh: 5 * 60_000, keep: 3 * 3_600_000, max: 150 });

/** One page of companies, hiring now or not, with how many there are in all and per type of work they're hiring for. */
export const listCompanies = (query: CompanyQuery) => pages.get(JSON.stringify(query), () => readCompanies(query));

async function readCompanies(query: CompanyQuery) {
  const q = query.q ? searchText(query.q) : "";
  const named = q ? Prisma.sql`c.name ILIKE ${`%${q}%`}` : Prisma.sql`TRUE`;

  const [rows, counts, all] = await Promise.all([
    prisma.$queryRaw<CompanyRow[]>`
      WITH open AS (SELECT j.company_id, j.category::text AS category, j.workplace::text AS workplace, j.anywhere, j.posted_at FROM jobs j WHERE ${SHOWN_SQL}),
      per_category AS (SELECT company_id, category, count(*) AS n FROM open GROUP BY 1, 2),
      o AS (
        SELECT company_id, count(*)::int AS jobs, max(posted_at) AS latest, bool_or(anywhere) AS anywhere,
               array_agg(DISTINCT workplace) AS workplaces
        FROM open GROUP BY company_id
      ),
      -- The page is picked first, so texts and types of work are read only for the companies on it.
      page AS (
        SELECT c.id, o.jobs, o.latest, o.anywhere, o.workplaces,
               row_number() OVER (ORDER BY ${ORDER[query.sort]}) AS position
        FROM companies c LEFT JOIN o ON o.company_id = c.id
        WHERE ${named}
          ${query.category ? Prisma.sql`AND c.id IN (SELECT company_id FROM per_category WHERE category = ${query.category})` : Prisma.empty}
        ORDER BY position
        LIMIT ${query.limit} OFFSET ${query.offset}
      ),
      -- All of the page's companies at once: one by one, each read every job shown again.
      kinds AS (
        SELECT company_id, array_agg(category ORDER BY n DESC, category) AS categories
        FROM per_category WHERE company_id IN (SELECT id FROM page) GROUP BY company_id
      )
      SELECT c.slug, c.name, c.logo_url AS logo, left(c.description, 600) AS description,
             COALESCE(p.jobs, 0) AS jobs, p.latest, COALESCE(p.anywhere, false) AS anywhere, COALESCE(p.workplaces, '{}') AS workplaces,
             COALESCE(k.categories, '{}') AS categories
      FROM page p JOIN companies c ON c.id = p.id LEFT JOIN kinds k ON k.company_id = p.id ORDER BY p.position`,
    // Companies hiring per type of work, for the same search, before the type is applied.
    prisma.$queryRaw<{ category: CategoryId; n: number }[]>`
      SELECT j.category::text AS category, count(DISTINCT j.company_id)::int AS n
      FROM jobs j JOIN companies c ON c.id = j.company_id
      WHERE ${SHOWN_SQL} AND ${named} GROUP BY j.category`,
    countCompanies(named),
  ]);

  const byCategory = new Map(counts.map((r) => [r.category, r.n]));
  const total = query.category ? (byCategory.get(query.category) ?? 0) : all;
  return {
    total,
    /** Companies matching the search, whatever their type of work. */
    all,
    categories: CATEGORIES.map((c) => ({ ...c, count: byCategory.get(c.id) ?? 0 })).filter((c) => c.count > 0),
    companies: rows.map((r): ListedCompany => ({
      slug: r.slug,
      name: r.name,
      logo: r.logo,
      description: r.description,
      jobs: r.jobs,
      categories: r.categories,
      workplaces: r.workplaces,
      anywhere: r.anywhere,
      latestPostedAt: r.latest?.toISOString() ?? null,
    })),
  };
}

/** Companies matching the search, hiring now or not. */
async function countCompanies(named: Prisma.Sql) {
  const [row] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM companies c WHERE ${named}`;
  return row?.n ?? 0;
}

/** One company, with what its open jobs have in common. Null for a slug no company has. */
export async function getCompany(slug: string) {
  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, logoUrl: true, description: true, websiteUrl: true, careersUrl: true, boards: { where: { active: true }, select: { ats: true }, distinct: ["ats"] } },
  });
  if (!company) return null;

  const id = company.id;
  const [[stats], categories, workplaces, countries] = await Promise.all([
    prisma.$queryRaw<{ jobs: number; anywhere: number; paid: number; latest: Date | null; pay_min: number | null; pay_max: number | null }[]>`
      SELECT count(*)::int AS jobs, count(*) FILTER (WHERE j.anywhere)::int AS anywhere,
             count(*) FILTER (WHERE j.salary_currency IS NOT NULL)::int AS paid, max(j.posted_at) AS latest,
             min(j.salary_usd_year_min) AS pay_min, max(j.salary_usd_year_max) AS pay_max
      FROM jobs j WHERE ${SHOWN_SQL} AND j.company_id = ${id}`,
    prisma.$queryRaw<{ id: CategoryId; count: number }[]>`
      SELECT j.category::text AS id, count(*)::int AS count FROM jobs j WHERE ${SHOWN_SQL} AND j.company_id = ${id}
      GROUP BY 1 ORDER BY 2 DESC, 1`,
    prisma.$queryRaw<{ id: Workplace; count: number }[]>`
      SELECT j.workplace::text AS id, count(*)::int AS count FROM jobs j WHERE ${SHOWN_SQL} AND j.company_id = ${id}
      GROUP BY 1 ORDER BY 2 DESC`,
    prisma.$queryRaw<{ code: string; count: number }[]>`
      SELECT country AS code, count(*)::int AS count FROM jobs j, unnest(j.countries) AS country
      WHERE ${SHOWN_SQL} AND j.company_id = ${id} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8`,
  ]);

  return {
    slug: company.slug,
    name: company.name,
    logo: company.logoUrl,
    description: company.description ? company.description.split("\n") : [],
    website: company.websiteUrl,
    careersUrl: company.careersUrl,
    /** The hiring systems its jobs are read from. */
    sources: company.boards.map((b) => b.ats),
    jobs: stats?.jobs ?? 0,
    anywhere: stats?.anywhere ?? 0,
    /** Jobs that publish pay, and the yearly range of those paid in US dollars. */
    paid: stats?.paid ?? 0,
    usdPay: stats?.pay_min != null && stats.pay_max != null ? { min: stats.pay_min, max: stats.pay_max } : null,
    latestPostedAt: stats?.latest?.toISOString() ?? null,
    categories: categories.map((c) => ({ ...c, label: CATEGORIES.find((x) => x.id === c.id)!.label })),
    workplaces,
    countries,
  };
}
