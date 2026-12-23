import { filtersToHref, jobsApiPath, parseFilters, type Country, type JobResults } from "@/lib/jobs";
import { redirect } from "next/navigation";
import type { AdSpace } from "@/lib/ads";
import { getJson } from "@/lib/api";
import { JobBoard, JobList } from "./job-board";
import styles from "./job-board.module.css";

export async function JobsSection({ searchParams, preview = false }: { preview?: boolean; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = parseFilters((key) => params[key]);
  if (preview && filtersToHref(filters) !== "/jobs") redirect(filtersToHref(filters));
  const [results, places, ads] = await Promise.all([
    getJson<JobResults>(jobsApiPath(preview ? { ...filters, workplace: ["remote"], page: 1 } : filters, undefined, preview ? 6 : undefined)),
    preview ? null : getJson<{ countries: Country[] }>("/api/countries"),
    preview ? null : getJson<AdSpace>("/api/ads"),
  ]);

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
  if (!results.updatedAt) {
    return (
      <div className={styles.empty} style={{ marginTop: 32 }}>
        <h3>Collecting jobs from company careers pages</h3>
        <p>The first import takes about a minute. Reload the page shortly.</p>
        <a className="button" href={filtersToHref(filters)}>Reload</a>
      </div>
    );
  }
  if (preview) return <JobList results={results} filters={filters} preview />;
  return <JobBoard results={results} filters={filters} countries={places?.countries ?? []} ads={ads} />;
}
