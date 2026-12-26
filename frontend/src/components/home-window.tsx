import { ArrowRight, Banknote, GraduationCap, MapPin } from "lucide-react";
import Link from "next/link";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { getLatest } from "@/lib/cached";
import { filtersToHref, formatCity, formatExperience, formatPay, jobHref, jobsApiPath, NO_FILTERS, WORKPLACES, type JobCard, type JobFilters } from "@/lib/jobs";
import { number } from "@/lib/insights";
import { jobProps, tracked } from "@/lib/tracking";
import { CompanyLogo } from "./company-logo";
import { Posted } from "./posted";
import styles from "./home-window.module.css";

const REMOTE: JobFilters = { ...NO_FILTERS, workplace: ["remote"] };
/** Types of work in the window's side list. The rest are a click away, on the jobs page. */
const TYPES = 7;
const ROWS = 6;

/** The latest remote jobs, for the home page: enough to pick from, as one company often posts many at once. */
export const getHomeJobs = () => getLatest(jobsApiPath(REMOTE, undefined, 60));

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const placeOf = (job: JobCard) => job.anywhere ? "Worldwide" : formatCity(job) ?? (job.countries.slice(0, 2).map((code) => countryNames.of(code)).join(", ") || "Country not specified");

/** The newest job of each company, those with pay or a logo first, and in the order they were posted. */
export function pickJobs(jobs: JobCard[], count = ROWS) {
  const newest = [...new Map(jobs.toReversed().map((job) => [job.company.toLowerCase(), job])).values()].reverse();
  const full = (job: JobCard) => Number(Boolean(job.salary)) + Number(Boolean(job.companyLogo));
  return newest.toSorted((a, b) => full(b) - full(a)).slice(0, count).toSorted((a, b) => b.postedAt.localeCompare(a.postedAt));
}

/** The job board in small, with real jobs: every line in it goes somewhere. */
export async function HomeWindow() {
  const results = await getHomeJobs();
  if (!results?.jobs.length) {
    return (
      <div className={styles.window} data-empty>
        <p>The latest jobs didn’t load just now.</p>
        <Link className="button" href={filtersToHref(REMOTE)}>See all remote jobs <ArrowRight size={18} aria-hidden /></Link>
      </div>
    );
  }
  const jobs = pickJobs(results.jobs);
  const featured = jobs.find((job) => job.salary) ?? jobs[0];
  const types = results.categories.filter((type) => type.id !== "other").toSorted((a, b) => b.count - a.count).slice(0, TYPES);
  return (
    <div className={styles.window}>
      <nav className={styles.types} aria-label="Remote jobs by type of work">
        <p>Type of work</p>
        <ul>
          {types.map(({ id, label, count }) => {
            const Icon = CATEGORY_ICONS[id];
            return <li key={id}><Link href={filtersToHref({ ...REMOTE, category: id })} prefetch={false}><Icon size={17} aria-hidden /><span>{label}</span><small>{number(count)}</small></Link></li>;
          })}
        </ul>
      </nav>
      <div className={styles.list}>
        <div className={styles.heading}>
          <h2>Latest remote jobs</h2>
          <Link href={filtersToHref(REMOTE)}>See all {number(results.matching)} <ArrowRight size={16} aria-hidden /></Link>
        </div>
        <ul>
          {jobs.map((job, i) => (
            <li key={job.id} data-featured={job === featured}>
              <CompanyLogo name={job.company} src={job.companyLogo} className={styles.logo} />
              <div>
                <h3><Link href={jobHref(job.id)} title={job.title} prefetch={false} {...tracked("job_opened", { ...jobProps(job), position: i + 1, from: "title" })}>{job.title}</Link></h3>
                <p>{job.company} · {placeOf(job)}</p>
              </div>
              <p className={styles.when}>{job.salary && <strong>{formatPay(job.salary)}</strong>}<Posted at={job.postedAt} /></p>
            </li>
          ))}
        </ul>
      </div>
      <aside className={styles.detail} aria-label="One of the latest jobs">
        <CompanyLogo name={featured.company} src={featured.companyLogo} className={styles.logo} />
        <p className={styles.title}>{featured.title}</p>
        <p>{featured.company}</p>
        <ul>
          <li><MapPin size={16} aria-hidden />{WORKPLACES[featured.workplace]}, {placeOf(featured)}</li>
          <li><Banknote size={16} aria-hidden />{featured.salary ? formatPay(featured.salary) : "Pay not listed"}</li>
          {featured.experienceYears !== null && <li><GraduationCap size={16} aria-hidden />{formatExperience(featured.experienceYears)}</li>}
        </ul>
        <Link className="button" href={jobHref(featured.id)} prefetch={false} {...tracked("job_opened", { ...jobProps(featured), position: jobs.indexOf(featured) + 1, from: "apply" })}>
          View job <ArrowRight size={16} aria-hidden />
        </Link>
      </aside>
    </div>
  );
}

/** Keeps the window's place on the page while its jobs load. */
export const HomeWindowSkeleton = () => <div className={styles.window} data-loading aria-hidden="true" />;
