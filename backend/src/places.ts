import { logoPath } from "./company-logo.ts";
import { prisma } from "./db.ts";
import { Prisma } from "./generated/prisma/client.ts";
import { CONTINENTS, continentOf, COUNTRIES, slugOf, type Continent } from "./geo.ts";
import { cached } from "./insights.ts";
import { CATEGORIES, SHOW_DAYS, SHOWN_SQL, type CategoryId } from "./jobs.ts";

/** Jobs shown now by where they are: continent → country → city → the companies hiring there. */

/** A city with fewer companies hiring has too little to show for a page of its own. */
export const CITY_PAGE_COMPANIES = 5;
/** Companies listed on a place's page, most jobs there first. */
const COMPANIES_LISTED = 60;
/** Left out: "Georgia" alone is as often the US state, so its numbers would be wrong. */
const UNSURE = "GE";

export interface PlaceCount {
  jobs: number;
  /** Of the jobs, those done remotely. */
  remote: number;
  companies: number;
}
export interface CountryPlace extends PlaceCount {
  code: string;
  slug: string;
  name: string;
  continent: Continent | null;
}
export interface CityPlaceCount extends PlaceCount {
  country: string;
  slug: string;
  name: string;
}

const COUNTS = Prisma.sql`count(*)::int AS jobs, count(*) FILTER (WHERE j.workplace = 'remote')::int AS remote, count(DISTINCT j.company_id)::int AS companies`;
const COUNTRY_BY_SLUG = new Map(COUNTRIES.map((c) => [slugOf(c.name), c]));

/** Every place with jobs, for browsing. Cities are those with a page. */
export function places() {
  return cached("places", async () => {
    const continentCodes = COUNTRIES.filter((c) => c.code !== UNSURE && continentOf(c.code)).map((c) => ({ code: c.code, continent: continentOf(c.code) }));
    const [countries, cities, continents, [rest]] = await Promise.all([
      prisma.$queryRaw<(PlaceCount & { code: string })[]>`
        SELECT c.code, ${COUNTS} FROM jobs j, unnest(j.countries) AS c(code)
        WHERE ${SHOWN_SQL} AND c.code <> ${UNSURE} GROUP BY 1 ORDER BY 2 DESC, 1`,
      prisma.$queryRaw<CityPlaceCount[]>`
        SELECT c.country_code AS country, c.slug, c.name, ${COUNTS}
        FROM jobs j JOIN job_cities jc ON jc.job_id = j.id JOIN cities c ON c.id = jc.city_id
        WHERE ${SHOWN_SQL} AND c.country_code <> ${UNSURE} GROUP BY c.id
        HAVING count(DISTINCT j.company_id) >= ${CITY_PAGE_COMPANIES} ORDER BY 4 DESC, 6 DESC, c.name, 1`,
      prisma.$queryRaw<(PlaceCount & { id: Continent })[]>`
        SELECT id, count(*)::int AS jobs, count(*) FILTER (WHERE remote)::int AS remote, count(DISTINCT company_id)::int AS companies FROM (
          SELECT DISTINCT m.continent AS id, j.id AS job, j.company_id, j.workplace = 'remote' AS remote
          FROM jobs j, unnest(j.countries) AS c(code) JOIN jsonb_to_recordset(${JSON.stringify(continentCodes)}::jsonb) AS m(code text, continent text) USING (code)
          WHERE ${SHOWN_SQL}
        ) jobs GROUP BY 1 ORDER BY 2 DESC`,
      prisma.$queryRaw<{ jobs: number; anywhere: number; unstated: number; city: number }[]>`
        SELECT count(*)::int AS jobs, count(*) FILTER (WHERE j.anywhere)::int AS anywhere,
               count(*) FILTER (WHERE NOT j.anywhere AND j.countries = '{}')::int AS unstated,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM job_cities jc WHERE jc.job_id = j.id))::int AS city
        FROM jobs j WHERE ${SHOWN_SQL}`,
    ]);
    const named = new Map(COUNTRIES.map((c) => [c.code, c.name]));
    return {
      days: SHOW_DAYS,
      /** Every job shown; those open to anyone anywhere; those naming no country, only a region or nothing we can read; those naming a city. */
      ...rest,
      continents: continents.map((c) => ({ ...c, name: CONTINENTS[c.id] })),
      countries: countries.filter((c) => named.has(c.code))
        .map((c): CountryPlace => ({ ...c, slug: slugOf(named.get(c.code)!), name: named.get(c.code)!, continent: continentOf(c.code) })),
      cities,
    };
  });
}

/** What the jobs in a place have in common, and who's hiring there. */
async function about(where: Prisma.Sql) {
  const [[counts], companies, categories, workplaces] = await Promise.all([
    prisma.$queryRaw<PlaceCount[]>`SELECT ${COUNTS} FROM jobs j WHERE ${where}`,
    prisma.$queryRaw<{ slug: string; name: string; logo: string | null; jobs: number }[]>`
      SELECT c.slug, c.name, c.logo_url AS logo, count(*)::int AS jobs FROM jobs j JOIN companies c ON c.id = j.company_id
      WHERE ${where} GROUP BY c.id ORDER BY 4 DESC, lower(c.name), c.id LIMIT ${COMPANIES_LISTED}`,
    prisma.$queryRaw<{ id: CategoryId; count: number }[]>`
      SELECT j.category::text AS id, count(*)::int AS count FROM jobs j WHERE ${where} GROUP BY 1 ORDER BY 2 DESC, 1`,
    prisma.$queryRaw<{ id: string; count: number }[]>`
      SELECT j.workplace::text AS id, count(*)::int AS count FROM jobs j WHERE ${where} GROUP BY 1 ORDER BY 2 DESC`,
  ]);
  return {
    ...counts,
    hiring: companies.map((c) => ({ ...c, logo: logoPath(c.slug, c.logo) })),
    categories: categories.filter((c) => c.id !== "other").map((c) => ({ ...c, label: CATEGORIES.find((x) => x.id === c.id)!.label })),
    workplaces,
  };
}

const inCity = (id: number) => Prisma.sql`j.id IN (SELECT job_id FROM job_cities WHERE city_id = ${id})`;

/** One country, by its slug ("united-states"): its cities, who's hiring, and how many jobs name no city. Null when unknown or without jobs. */
export async function countryPlace(slug: string) {
  const country = COUNTRY_BY_SLUG.get(slug);
  if (!country || country.code === UNSURE) return null;
  const { code, name } = country;
  return cached(`country ${code}`, async () => {
    const where = Prisma.sql`${SHOWN_SQL} AND j.countries && ${[code]}::text[]`;
    const [all, [none], { cities }] = await Promise.all([
      about(where),
      prisma.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM jobs j WHERE ${where}
          AND NOT EXISTS (SELECT 1 FROM job_cities jc JOIN cities c ON c.id = jc.city_id WHERE jc.job_id = j.id AND c.country_code = ${code})`,
      places(),
    ]);
    if (!all.jobs) return null;
    return { code, slug, name, continent: continentOf(code), days: SHOW_DAYS, ...all, withoutCity: none.n, cities: cities.filter((c) => c.country === code) };
  });
}

/** One city of a country, with who's hiring there. Null when unknown, or with too few companies for a page. */
export async function cityPlace(countrySlug: string, slug: string) {
  const country = COUNTRY_BY_SLUG.get(countrySlug);
  if (!country || country.code === UNSURE) return null;
  const { cities } = await places();
  if (!cities.some((c) => c.country === country.code && c.slug === slug)) return null;
  return cached(`city ${country.code} ${slug}`, async () => {
    const city = await prisma.city.findUnique({ where: { countryCode_slug: { countryCode: country.code, slug } } });
    if (!city) return null;
    return {
      slug, name: city.name, days: SHOW_DAYS,
      country: { code: country.code, slug: countrySlug, name: country.name },
      ...await about(Prisma.sql`${SHOWN_SQL} AND ${inCity(city.id)}`),
      others: cities.filter((c) => c.country === country.code && c.slug !== slug).slice(0, 12),
    };
  });
}
