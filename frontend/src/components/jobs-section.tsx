import type { AdSpace } from "@/lib/ads";
import { getAds, getCountries, getLatest } from "@/lib/cached";
import { filtersToHref, jobsApiPath, parseFilters, toList, type Country, type JobFilters, type JobListing, type JobResults } from "@/lib/jobs";
import { readPublicOr } from "@/lib/public-api";
import { JobBoard, JobList } from "./job-board";
import styles from "./job-board.module.css";

interface Around { countries: Promise<Country[]>; ads: Promise<AdSpace | null> }

/**
 * What every job list has around it, the same whatever the search. Ask for it outside <Suspense>: it's kept with the
 * page's frame then, instead of being read again for each visitor.
 */
export const aroundJobs = (): Around => ({ countries: getCountries(), ads: getAds() });

/** The jobs a visitor's address asks for: any search, filter or page. */
export async function JobsSection({ searchParams, around }: { searchParams: Promise<Record<string, string | string[] | undefined>>; around: Around }) {
  const params = await searchParams;
  const filters = parseFilters((key) => params[key]);
  const results = await readPublicOr<JobResults>(jobsApiPath(filters));
  return <Jobs results={results && toList(results)} filters={filters} around={around} />;
}

/** One fixed list, on a page that is otherwise kept: read for each visitor, so a job that closed isn't in it. */
export async function FixedJobs({ filters, around }: { filters: JobFilters; around: Around }) {
  const results = await readPublicOr<JobResults>(jobsApiPath(filters));
  return <Jobs results={results && toList(results)} filters={filters} around={around} />;
}

/** The latest remote jobs, for the home page. */
export async function LatestJobs({ filters }: { filters: JobFilters }) {
  const results = await getLatest(jobsApiPath(filters, undefined, 6));
  return results?.updatedAt ? <JobList results={results} filters={filters} preview /> : <NoJobs results={results} filters={filters} />;
}

async function Jobs({ results, filters, around }: { results: JobListing | null; filters: JobFilters; around: Around }) {
  if (!results?.updatedAt) return <NoJobs results={results} filters={filters} />;
  const [countries, ads] = await Promise.all([around.countries, around.ads]);
  return <JobBoard results={results} filters={filters} countries={countries} ads={ads} />;
}

/** The API didn't answer, or has nothing yet. */
function NoJobs({ results, filters }: { results: JobListing | null; filters: JobFilters }) {
  if (!results) {
    return (
      <div className={styles.empty} style={{ marginTop: 32 }}>
        <h3>The job list didn’t load</h3>
        <p>We couldn’t reach it just now. Wait a moment, then try again.</p>
        {/* A full page load rather than a client navigation, so the request really is repeated. */}
        <a className="button" href={filtersToHref(filters)}>Try again</a>
      </div>
    );
  }
  return (
    <div className={styles.empty} style={{ marginTop: 32 }}>
      <h3>Collecting jobs from company careers pages</h3>
      <p>The first import takes about a minute. Reload the page shortly.</p>
      <a className="button" href={filtersToHref(filters)}>Reload</a>
    </div>
  );
}
