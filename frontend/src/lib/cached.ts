import { cacheLife, cacheTag } from "next/cache";
import { readPublic } from "./public-api";
import type { AdSpace } from "./ads";
import type { Report } from "./insights";
import type { Country, JobResults } from "./jobs";
import { toList } from "./jobs";
import type { CountryDetail, Places } from "./places";

/**
 * Public answers that pages keep and share, and for how long. Only for pages asked for again and again: a job's or
 * a company's page is mostly asked for once in a day, so keeping a copy of each would cost more than building it.
 *
 * The API says when something changed, by name (app/revalidate/route.ts): "jobs" after each import, "ads" when one
 * goes live, changes or comes down. The times are for when it can't.
 */
const HOUR = 3600;
const DAY = 24 * HOUR;

/**
 * What a cached reader returns. When the API is away it throws, and Next keeps showing the last good copy. Two cases
 * give null for a minute instead: while the site is being built, so the build goes on, and `optional` parts, which a
 * page goes without rather than failing.
 */
async function read<T>(path: string, revalidate: number, { optional = false } = {}): Promise<T | null> {
  try {
    const answer = await readPublic<T>(path);
    cacheLife({ stale: 300, revalidate, expire: Math.max(DAY, revalidate * 4) });
    return answer;
  } catch (error) {
    if (!optional && process.env.NEXT_PHASE !== "phase-production-build") throw error;
    console.error("Could not load from the jobs API:", error);
    cacheLife({ stale: 60, revalidate: 60, expire: 600 });
    return null;
  }
}

/** The brand ads, the same on every page that shows them. */
export async function getAds() {
  "use cache";
  cacheTag("ads");
  return read<AdSpace>("/api/ads", 6 * HOUR, { optional: true });
}

/** Countries with jobs, as the job filters list them. By the clock only: every page with a job list keeps it. */
export async function getCountries(): Promise<Country[]> {
  "use cache";
  const answer = await read<{ countries: Country[] }>("/api/countries", 6 * HOUR, { optional: true });
  return (answer?.countries ?? []).filter((c) => c.eligible > 0).map(({ code, name, eligible }) => ({ code, name, eligible }));
}

/** The latest jobs, for the home page. */
export async function getLatest(path: string) {
  "use cache";
  cacheTag("jobs");
  const results = await read<JobResults>(path, HOUR);
  return results && toList(results);
}

/** How many jobs a market has, by type of work, for its page's questions. */
export async function getCounts(path: string) {
  "use cache";
  const results = await read<JobResults>(path, 6 * HOUR);
  return results && { matching: results.matching, categories: results.categories };
}

/** Numbers for a market's page, or the reports. By the clock only: there are 24 such pages, and each new copy is charged for. */
export async function getNumbers<T = Report>(path: string) {
  "use cache";
  return read<T>(path, 6 * HOUR);
}

export async function getPlaces() {
  "use cache";
  cacheTag("places");
  return read<Places>("/api/places", HOUR);
}

/** Null for a country without jobs. */
export async function getCountry(slug: string) {
  "use cache";
  cacheTag("places");
  return read<CountryDetail>(`/api/places/${encodeURIComponent(slug)}`, HOUR);
}
