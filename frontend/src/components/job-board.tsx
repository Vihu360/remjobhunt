"use client";

import { ArrowRight, ArrowUpRight, Building2, ChevronDown, Clock, ChevronLeft, ChevronRight, Bookmark, Globe, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { CompanyLogo } from "./company-logo";
import { startProgress, useListLoading } from "@/lib/progress";
import { rememberJobsList } from "./back-to-jobs";
import { FilterSelect } from "./filter-select";
import { usePremium, useSavedJobs } from "./premium";
import {
  ago, companyHref, EXPERIENCE, EXPERIENCE_STEPS, filtersToHref, formatCity, formatExperience, formatPay, jobHref, KINDS, PAGE_SIZE, plural, POSTED, SORTS, WORKPLACES,
  type Country, type JobCard, type JobListing, type Workplace, type JobFilters,
} from "@/lib/jobs";
import { setZone, useZone } from "@/lib/stored";
import { track } from "@/lib/analytics";
import { jobProps, tracked } from "@/lib/tracking";
import type { AdSpace } from "@/lib/ads";
import { AdSlots } from "./ad-slots";
import { Mascot } from "./mascot";
import { JobCardsSkeleton } from "./skeleton";
import { formatHour, teamHoursInDay, useNow, WORKDAY } from "@/lib/time";
import styles from "./job-board.module.css";

const ZONES = [
  ["America/Vancouver", "Vancouver"], ["America/Mexico_City", "Mexico City"], ["America/Chicago", "Chicago"],
  ["America/New_York", "New York"], ["America/Sao_Paulo", "São Paulo"], ["Europe/London", "London"],
  ["Europe/Lisbon", "Lisbon"], ["Europe/Berlin", "Berlin"], ["Africa/Lagos", "Lagos"], ["Africa/Nairobi", "Nairobi"],
  ["Asia/Dubai", "Dubai"], ["Asia/Kolkata", "Bengaluru, Delhi"], ["Asia/Singapore", "Singapore"],
  ["Asia/Tokyo", "Tokyo"], ["Australia/Sydney", "Sydney"],
];

// Some browsers still report the older name for the same zone.
const ALIASES: Record<string, string> = { "Asia/Calcutta": "Asia/Kolkata" };

const zoneName = (zone: string) => ZONES.find(([id]) => id === zone)?.[1] ?? zone.split("/").pop()!.replaceAll("_", " ");
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

/** Types of work as radio buttons, with a box to find one. "All types" and the picked one always show. */
function KindList({ kinds, total, selected, onChange }: {
  kinds: JobListing["categories"]; total: number; selected: JobFilters["category"]; onChange: (id: JobFilters["category"]) => void;
}) {
  const [find, setFind] = useState("");
  const words = find.trim().toLowerCase();
  // Any word of the name may start with what's typed: "eng" finds both kinds of engineering.
  const matches = (label: string) => !words || ` ${label.toLowerCase().replace(/[^a-z0-9]+/g, " ")}`.includes(` ${words}`);
  const shown = [{ id: "" as const, label: "All types", count: total }, ...kinds].filter((k) => k.id === "" || k.id === selected || matches(k.label));

  return (
    <>
      <input type="search" className={styles.countryFind} placeholder="Find a type of work" aria-label="Find a type of work"
        value={find} onChange={(e) => setFind(e.target.value)} />
      {shown.map(({ id, label, count }) => (
        <label key={id}>
          <input type="radio" name="category" value={id} checked={selected === id} onChange={() => onChange(id)} />
          {label} <span>{count.toLocaleString("en")}</span>
        </label>
      ))}
      {words && !kinds.some((k) => matches(k.label)) && <p className={styles.countryNone}>No type of work by that name.</p>}
    </>
  );
}

/** "Jobs in New York, United States"; "Jobs in Germany that name no city". The name is read from the address: "US-new-york". */
function cityFilterLabel(city: string) {
  const country = countryNames.of(city.slice(0, 2)) ?? city.slice(0, 2);
  const slug = city.slice(3);
  if (slug === "none") return `Jobs in ${country} that name no city`;
  return `Jobs in ${slug.replace(/(^|-)(\p{L})/gu, (_, dash: string, letter: string) => `${dash && " "}${letter.toUpperCase()}`)}, ${country}`;
}

/** Countries listed before "Show all", those with the most jobs: enough for most people, short enough not to need a scrollbar of its own. */
const FIRST_COUNTRIES = 8;

/** Countries as checkboxes, ticked ones first, with a box to find one in the long list. */
function CountryChecklist({ countries, selected, onChange }: {
  countries: Country[]; selected: string[]; onChange: (codes: string[]) => void;
}) {
  const [find, setFind] = useState("");
  const [all, setAll] = useState(false);
  const words = find.trim().toLowerCase();
  // Countries with jobs, plus any ticked one (even from an old link) so it can be unticked.
  const known = new Map(countries.map((c) => [c.code, c]));
  const ticked = selected.map((code) => known.get(code) ?? { code, name: countryNames.of(code) ?? code, eligible: 0 });
  const others = countries.filter((c) => c.eligible > 0 && !selected.includes(c.code));
  const matching = [...ticked, ...others].filter((c) => !words || ` ${c.name.toLowerCase()}`.includes(` ${words}`) || c.code.toLowerCase() === words);
  const most = [...others].sort((a, b) => b.eligible - a.eligible).slice(0, Math.max(0, FIRST_COUNTRIES - ticked.length));
  const short = [...ticked, ...most];
  const shown = all || words ? matching : short;

  return (
    <div className={styles.countries}>
      <input type="search" className={styles.countryFind} placeholder="Find a country" aria-label="Find a country"
        value={find} onChange={(e) => setFind(e.target.value)} />
      <div className={styles.countryList}>
        {shown.map((c) => {
          const on = selected.includes(c.code);
          return (
            <label key={c.code}>
              <input type="checkbox" name="country" value={c.code} checked={on}
                onChange={() => onChange(on ? selected.filter((code) => code !== c.code) : [...selected, c.code])} />
              {c.name} <span>{c.eligible.toLocaleString("en")}</span>
            </label>
          );
        })}
        {shown.length === 0 && <p className={styles.countryNone}>No country by that name.</p>}
      </div>
      {!words && matching.length > short.length && (
        <button type="button" className={styles.countryMore} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${matching.length} countries`}
        </button>
      )}
    </div>
  );
}

/** One filter section. Which ones are open is up to the board, so it can keep at most two open at once. */
/** Filter sections open at once: enough to compare two, few enough to keep the list short. */
const MAX_OPEN_GROUPS = 2;

function FilterGroup({ title, open, onToggle, children }: {
  title: string; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <details className={styles.filterGroup} open={open}>
      {/* The board opens and closes it, rather than the browser, so the open sections stay in step with its list. */}
      <summary onClick={(e) => { e.preventDefault(); onToggle(); }}>{title}<ChevronDown size={16} aria-hidden /></summary>
      <fieldset className={styles.categories}>
        <legend className="visually-hidden">{title}</legend>
        {children}
      </fieldset>
    </details>
  );
}

export function JobBoard({ results, filters, countries, ads }: { results: JobListing; filters: JobFilters; countries: Country[]; ads: AdSpace | null }) {
  const device = useZone();
  const zone = device && (ALIASES[device] ?? device);
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [shown, setShown] = useOptimistic(filters);
  const [expanded, setExpanded] = useState(false);
  // The open filter sections, oldest first. Opening a third closes the one opened first.
  const [openGroups, setOpenGroups] = useState<string[]>(["Date posted", "Workplace"]);
  const group = (title: string) => ({
    open: openGroups.includes(title),
    onToggle: () => setOpenGroups((list) => list.includes(title) ? list.filter((t) => t !== title) : [...list, title].slice(-MAX_OPEN_GROUPS)),
  });
  const search = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The list as it is now, for the job page's back link.
  const listHref = filtersToHref(filters);
  const [list, loading] = useListLoading<HTMLDivElement>(listHref);
  useEffect(() => rememberJobsList(listHref), [listHref]);

  const lastSearch = useRef(filters.q);
  useEffect(() => {
    if (search.current && search.current.value.trim() === lastSearch.current) {
      search.current.value = filters.q;
      lastSearch.current = filters.q;
    }
  }, [filters.q]);

  // One event once the choices settle, with what they found: not one for every letter typed.
  const changed = useRef(false);
  useEffect(() => {
    if (!changed.current) return;
    const settled = setTimeout(() => {
      changed.current = false;
      const { q, company, city, category, country, anywhere, posted, workplace, kind, experience, sort } = filters;
      track("jobs_filtered", { query: q, company, city, category, country, anywhere, posted, workplace, kind, experience, sort, results: results.matching });
    }, 1500);
    return () => clearTimeout(settled);
  }, [filters, results.matching]);

  function update(change: Partial<JobFilters> = {}) {
    clearTimeout(timer.current);
    const selected = { ...shown, q: search.current?.value.trim() ?? shown.q, ...change, page: 1 };
    lastSearch.current = selected.q;
    changed.current = true;
    startProgress(filtersToHref(selected));
    startNavigation(() => {
      setShown(selected);
      router.replace(filtersToHref(selected), { scroll: false });
    });
  }

  // Nothing ticked shows every job; ticking narrows to those workplaces.
  const workplaces = shown.workplace;
  const hasHours = results.jobs.some((job) => job.coreHours && job.teamZone);
  const zoneOptions = zone && !ZONES.some(([id]) => id === zone) ? [[zone, zoneName(zone)], ...ZONES] : ZONES;
  // How many filters are on, for the Filters button on small screens.
  const activeCount = [filters.company, filters.city, filters.category, filters.q, filters.country.length, filters.posted,
    filters.workplace.length, filters.anywhere, filters.kind, filters.experience.length].filter(Boolean).length;
  // "Clear filters" undoes what this panel sets. The search words, sort order, company and city have their own controls.
  const panelOn = Boolean(shown.posted || shown.workplace.length || shown.kind || shown.experience.length || shown.category || shown.country.length || shown.anywhere);
  const clearFilters = () => update({ posted: "", workplace: [], kind: "", experience: [], category: "", country: [], anywhere: false });
  return (
    <>
      {filters.company && (
        // Jobs at one company, as its page links here: its name, a way back to it, and a way out to every company.
        <p className={styles.companyFilter}>
          <span>Jobs at <Link href={companyHref(filters.company)}>{results.jobs[0]?.company ?? "this company"}</Link></span>
          <Link href={filtersToHref({ ...filters, company: "", page: 1 })} scroll={false} aria-label="Show jobs at every company">
            <X size={16} aria-hidden /> All companies
          </Link>
        </p>
      )}
      {filters.city && (
        <p className={styles.companyFilter}>
          <span>{cityFilterLabel(filters.city)}</span>
          <Link href={filtersToHref({ ...filters, city: "", page: 1 })} scroll={false} aria-label="Show jobs in every city">
            <X size={16} aria-hidden /> All cities
          </Link>
          <Link href="/places#cities">Pick another city</Link>
        </p>
      )}
      <ul className={styles.source} aria-label="About these jobs">
        <li><Building2 size={16} aria-hidden />{results.companies.toLocaleString("en")} {results.companies === 1 ? "company" : "companies"} tracked</li>
        {/* Company careers pages, or Y Combinator's for YC startups. */}
        <li><ArrowUpRight size={16} aria-hidden />Apply at the source</li>
      </ul>
      <div className={styles.board}>
        <aside className={styles.sidebar} aria-label="Job filters">
          <div className={styles.filterBar}>
            <h3 className={styles.filterHeader}><SlidersHorizontal size={18} aria-hidden /> Filters</h3>
            <button type="button" className={styles.filterToggle} aria-controls="job-filters"
              aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              <SlidersHorizontal size={18} aria-hidden /> Filters
              {activeCount > 0 && <span>({activeCount})</span>}
              <ChevronDown size={16} aria-hidden />
            </button>
            {panelOn && <button type="button" className={styles.clearFilters} onClick={clearFilters}>Clear filters</button>}
          </div>
          <div id="job-filters" className={styles.filters} data-expanded={expanded}>
            <FilterGroup title="Date posted" {...group("Date posted")}>
              {Object.entries({ "": "Last 15 days", ...POSTED }).map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name="posted" value={value} checked={shown.posted === value}
                    onChange={() => update({ posted: value as JobFilters["posted"] })} />
                  {label}
                </label>
              ))}
            </FilterGroup>
            <FilterGroup title="Workplace" {...group("Workplace")}>
              {(Object.keys(WORKPLACES) as Workplace[]).map((value) => {
                const on = workplaces.includes(value);
                return (
                  <label key={value} className={styles.check}>
                    <input type="checkbox" name="workplace" value={value} checked={on}
                      onChange={() => {
                        const next = on ? workplaces.filter((w) => w !== value) : [...workplaces, value];
                        // Keep the order of the boxes, so the URL is the same however they were ticked.
                        update({ workplace: (Object.keys(WORKPLACES) as Workplace[]).filter((w) => next.includes(w)) });
                      }} />
                    {WORKPLACES[value]}
                  </label>
                );
              })}
            </FilterGroup>
            <FilterGroup title="Job or internship" {...group("Job or internship")}>
              {Object.entries({ "": "Both", ...KINDS }).map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name="kind" value={value} checked={shown.kind === value}
                    onChange={() => update({ kind: value as JobFilters["kind"] })} />
                  {label}
                </label>
              ))}
            </FilterGroup>
            <FilterGroup title="Experience required" {...group("Experience required")}>
              {EXPERIENCE_STEPS.map((value) => {
                const on = shown.experience.includes(value);
                return (
                  <label key={value} className={styles.check}>
                    <input type="checkbox" name="experience" value={value} checked={on}
                      onChange={() => update({ experience: EXPERIENCE_STEPS.filter((e) => (e === value ? !on : shown.experience.includes(e))) })} />
                    {EXPERIENCE[value]}
                  </label>
                );
              })}
            </FilterGroup>
            <FilterGroup title="Type of work" {...group("Type of work")}>
              <KindList kinds={results.categories} total={results.total} selected={shown.category} onChange={(category) => update({ category })} />
            </FilterGroup>
            <FilterGroup title="Country" {...group("Country")}>
              <CountryChecklist countries={countries} selected={shown.country} onChange={(country) => update({ country })} />
              <label className={styles.check}>
                <input type="checkbox" checked={shown.anywhere} onChange={(e) => update({ anywhere: e.target.checked })} />
                {shown.country.length ? "Include worldwide jobs" : "Open worldwide only"}
              </label>
            </FilterGroup>
            {hasHours && (
              <FilterGroup title="Time zone" {...group("Time zone")}>
                <label className="visually-hidden" htmlFor="filter-zone">My day runs on</label>
                <FilterSelect
                  id="filter-zone" className={styles.control} placeholder="Finding your time zone"
                  value={zone ?? ""} onChange={(v) => v && setZone(v)}
                  options={zoneOptions.map(([value, name]) => ({ value, label: `${name} time` }))}
                />
              </FilterGroup>
            )}
          </div>
        </aside>
        <div className={styles.resultsColumn}>
          <div className={styles.resultControls}>
            <form className={styles.search} role="search" onSubmit={(e) => { e.preventDefault(); update(); }}>
              <Search size={18} aria-hidden />
              <input ref={search} aria-label="Role, skill or company" name="q" type="search" maxLength={100}
                defaultValue={filters.q} placeholder="Search role, skill or company"
                onChange={() => {
                  clearTimeout(timer.current);
                  timer.current = setTimeout(() => update(), 300);
                }} />
            </form>
            <div className={styles.sort}>
              <label htmlFor="sort-jobs">Sort by</label>
              <FilterSelect id="sort-jobs" className={styles.sortSelect} value={shown.sort}
                onChange={(v) => update({ sort: v as JobFilters["sort"] })}
                options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))} />
            </div>
          </div>
          {ads && <AdSlots space={ads} />}

          <div ref={list} className={styles.listStart}>
            <section key={listHref} aria-label="Job results">
              <JobList results={results} filters={filters} loading={loading || navigating} />
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export function JobList({ results, filters, loading = false, preview = false }: { results: JobListing; filters: JobFilters; loading?: boolean; preview?: boolean }) {
  const device = useZone();
  const zone = device && (ALIASES[device] ?? device);
  const now = useNow();
  const saved = useSavedJobs();
  const { me } = usePremium();
  // One page: the jobs the API gave, all at once.
  const jobs = results.jobs;
  const pages = Math.max(1, Math.ceil(results.matching / PAGE_SIZE));
  const first = (filters.page - 1) * PAGE_SIZE;

  return (
    <>
      {loading ? <JobCardsSkeleton count={jobs.length || 6} /> : jobs.length === 0 ? (
        <div className={styles.empty}>
          <Mascot mood="search" className={styles.emptyMascot} />
          <h3>No jobs match that yet</h3>
          {filters.posted === "2h" ? (
            <>
              <p>We check every company’s careers page once an hour, so new jobs show up here soon.</p>
              <Link className="button" href={filtersToHref({ ...filters, posted: "24h", page: 1 })} scroll={false}>Show the last 24 hours</Link>
            </>
          ) : (
            <>
              <p>Try a broader word, another country, or any type of work.</p>
              <Link className="button" href={filtersToHref({})} scroll={false}>Show all jobs</Link>
            </>
          )}
        </div>
      ) : (
        <ul className={styles.grid} data-preview={preview}>
          {jobs.map((job, i) => (
            <li key={job.id} className={styles.card} data-category={job.category}>
              <div className={styles.cardTop}>
                <p><CompanyLogo name={job.company} src={job.companyLogo} className={styles.monogram} /><span className={styles.company}>{job.company}</span></p>
                <p className={styles.tags}>
                  <span className={styles.workplace} data-workplace={job.workplace}>{WORKPLACES[job.workplace]}</span>
                  {job.internship
                    ? <span className={styles.level}>Internship</span>
                    : job.experienceYears !== null && <span className={styles.level}>{formatExperience(job.experienceYears)}</span>}
                  {me?.premium && job.yc && <span className={styles.yc}>Apply on YC</span>}
                </p>
                <button
                  type="button" className={styles.save} aria-pressed={saved.isSaved(job.id)}
                  aria-label={`Save ${job.title} at ${job.company}`} onClick={() => saved.toggle(job.id)}
                >
                  <Bookmark size={21} fill={saved.isSaved(job.id) ? "currentColor" : "none"} aria-hidden />
                </button>
              </div>
              <h3><Link href={jobHref(job.id)} title={job.title} {...tracked("job_opened", { ...jobProps(job), position: first + i + 1, from: "title" })}>{job.title}</Link></h3>
              <p className={job.salary ? styles.pay : styles.noPay}>{job.salary ? formatPay(job.salary) : "Pay not listed"}</p>
              {job.coreHours && job.teamZone && <DayRuler job={job} zone={zone} now={now} />}
              {/* Footer: where, when, and the way to apply, on one line. */}
              <div className={styles.cardFoot}>
                <p className={styles.where}>
                  {job.anywhere ? <Globe size={15} aria-hidden /> : <MapPin size={15} aria-hidden />}
                  <span title={job.cities.length ? job.cities.join(", ") : undefined}>{job.anywhere ? "Worldwide" : formatCity(job) ?? (job.countries.map((code) => countryNames.of(code)).join(", ") || "Country not specified")}</span>
                </p>
                {now && <p className={styles.posted}><Clock size={15} aria-hidden /><span className="visually-hidden">Posted </span>{ago(job.postedAt, now)}</p>}
                {/* Opens the job's own page: the description first, with the way to apply there. */}
                <Link className={styles.apply} href={jobHref(job.id)} aria-label={`Apply for ${job.title} at ${job.company}`}
                  {...tracked("job_opened", { ...jobProps(job), position: first + i + 1, from: "apply" })}>
                  Apply <ArrowRight size={15} aria-hidden />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!preview && <div className={styles.more}>
        {jobs.length > 0 && !loading && (
          <p>Showing {(first + 1).toLocaleString("en")}–{(first + jobs.length).toLocaleString("en")} of {plural(results.matching, "job")}</p>
        )}
        {pages > 1 && <Pagination filters={filters} pages={pages} />}
      </div>}
    </>
  );
}

/** Page numbers around the current page: 1 … 4 5 [6] 7 8 … 40. */
function pageNumbers(current: number, pages: number) {
  const shown = new Set([1, pages, current - 2, current - 1, current, current + 1, current + 2].filter((n) => n >= 1 && n <= pages));
  const sorted = [...shown].sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) items.push(n - sorted[i - 1] === 2 ? n - 1 : "gap");
    items.push(n);
  });
  return items;
}

function Pagination({ filters, pages }: { filters: JobFilters; pages: number }) {
  const current = Math.min(filters.page, pages);
  const href = (page: number) => filtersToHref({ ...filters, page });
  return (
    <nav className={styles.pagination} aria-label="Job pages">
      {current > 1
        ? <Link href={href(current - 1)} scroll={false} aria-label="Previous page"><ChevronLeft size={18} aria-hidden /></Link>
        : <span aria-hidden="true"><ChevronLeft size={18} /></span>}
      {pageNumbers(current, pages).map((n, i) => n === "gap"
        ? <span key={`gap${i}`} aria-hidden="true">…</span>
        : <Link key={n} href={href(n)} scroll={false} aria-current={n === filters.page ? "page" : undefined} aria-label={`Page ${n}`}>{n}</Link>)}
      {current < pages
        ? <Link href={href(current + 1)} scroll={false} aria-label="Next page"><ChevronRight size={18} aria-hidden /></Link>
        : <span aria-hidden="true"><ChevronRight size={18} /></span>}
    </nav>
  );
}

/** The viewer's 24 hours, with their 9 to 5 in white and the team's core hours in ink. */
function DayRuler({ job, zone, now }: { job: JobCard; zone: string | null; now: number | null }) {
  const percent = (hour: number) => `${(hour / 24) * 100}%`;
  const hours = job.coreHours && job.teamZone && zone && now ? teamHoursInDay(job.coreHours, job.teamZone, zone, now) : null;

  let text = " ";
  if (hours) {
    const range = `${formatHour(hours.start)} to ${formatHour(hours.end)}`;
    const shared = Math.round(hours.shared * 4) / 4;
    const verdict = shared === hours.length ? "all in your day" : shared === 0 ? "outside your day" : `${shared} of ${hours.length} hours in your day`;
    text = `${range}, ${verdict}`;
  }

  return (
    <div className={styles.ruler}>
      <p>{text}</p>
      <div className={styles.track} aria-hidden="true">
        <i className={styles.workday} style={{ left: percent(WORKDAY.start), width: percent(WORKDAY.end - WORKDAY.start) }} />
        {hours?.segments.map((s) => <i key={s.start} className={styles.team} style={{ left: percent(s.start), width: percent(s.end - s.start) }} />)}
      </div>
      <div className={styles.ticks} aria-hidden="true">
        <span style={{ left: percent(WORKDAY.start) }}>9:00</span>
        <span style={{ left: percent(WORKDAY.end) }}>17:00</span>
      </div>
    </div>
  );
}
