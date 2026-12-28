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
  category: CategoryId;
  type: string | null;
  salary: Salary | null;
  hiresIn: string;
  /** Premium: null without it. */
  applyUrl: string | null;
  /** Premium fields the API held back from this visitor. */
  locked?: ("applyUrl" | "fullDescription" | "founders" | "founderPosts")[];
  postedAt: string;
  teamZone: string | null;
  coreHours: { start: number; end: number } | null;
}

/** A company founder, as Y Combinator or Wikidata lists them. */
export interface Founder {
  name: string;
  title: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  source: "ycombinator" | "wikidata";
  /** The page that lists the founder. */
  sourceUrl: string;
}

/** A recruiting email or phone number the company published in one of its job descriptions. */
export interface HiringContact {
  kind: "email" | "phone";
  value: string;
  /** The sentence it appeared in. */
  context: string;
}

export interface JobDetail extends ListedJob {
  /** The opening of the description, which everyone gets. */
  description: string[];
  /** All of it. Premium: null without it. */
  fullDescription: string[] | null;
  /** Premium: null without it. */
  founders: Founder[] | null;
  /** Founders' hiring posts and profiles, picked by hand. Premium: null without it. */
  founderPosts: { name: string; label: string; href: string }[] | null;
  hiringContacts: HiringContact[];
  related: {
    companyJobs: number;
    /** Its other roles. Premium: null without it. */
    companyRoles: { id: string; title: string; hiresIn: string }[] | null;
    categoryJobs: number;
    /** Up to six similar jobs at other companies. */
    similar: ListedJob[];
  };
}

/** "1 job", "2,134 jobs" */
export const plural = (n: number, word: string) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

/** How long ago something was posted: "5 minutes ago", "yesterday", "3 days ago". */
export function ago(iso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return minutes < 2 ? "just now" : `${minutes} minutes ago`;
  if (minutes < 1440) return `${plural(Math.floor(minutes / 60), "hour")} ago`;
  const days = Math.floor(minutes / 1440);
  if (days === 1) return "yesterday";
  return days < 60 ? `${days} days ago` : `${plural(Math.floor(days / 30), "month")} ago`;
}

const shortCountryNames = new Intl.DisplayNames(["en"], { type: "region", style: "short" });
/** The first city with its country, and how many more there are: "Austin, US", "London + 2 more". Null when no city is named. */
export function formatCity({ cities, countries }: Pick<ListedJob, "cities" | "countries">) {
  if (!cities.length) return null;
  if (cities.length > 1) return `${cities[0]} + ${cities.length - 1} more`;
  return countries.length === 1 ? `${cities[0]}, ${shortCountryNames.of(countries[0])}` : cities[0];
}

export const jobHref = (id: string) => `/jobs/${encodeURIComponent(id)}`;
/**
 * The job id in a page's address, "ai-script-editor-foxelli-group-12345". Ids from before looked otherwise (the page
 * forwards those), and could hold "%2F" or "%20" themselves, and Next gives the page the
 * address part sometimes decoded, sometimes not: "%25" (a "%", encoded) is never in an id, so it tells which.
 */
export const jobIdFrom = (param: string) => (param.includes("%25") ? decodeURIComponent(param) : param);
/** Applying on Y Combinator's own jobs page takes an account there. */
export const needsYcAccount = (applyUrl: string) => applyUrl.startsWith("https://www.ycombinator.com/");
export const companyHref = (slug: string) => `/companies/${encodeURIComponent(slug)}`;
export const categoryLabel = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!.label;

export interface ListedJob extends Job {
  /** Remote, hybrid (some days at an office) or on-site. */
  workplace: Workplace;
  internship: boolean;
  /** Fewest years of experience asked for; 0 when none are needed, null when the job doesn't say. */
  experienceYears: number | null;
  /** The company's logo, if one was found. */
  companyLogo: string | null;
  /** The company's page: companyHref(companySlug). */
  companySlug: string;
  /** Open to people anywhere: no country or region limit. */
  anywhere: boolean;
  /** Cities hiresIn names, as far as they can be read. */
  cities: string[];
  /** ISO country codes read from hiresIn. */
  countries: string[];
  regions: string[];
}

/** What a card in a list of jobs shows. The page carries only this for each, not everything the API knows. */
export type JobCard = Pick<ListedJob, "id" | "title" | "company" | "companyLogo" | "category" | "workplace" | "internship" | "experienceYears" | "salary"
  | "anywhere" | "cities" | "countries" | "postedAt" | "teamZone" | "coreHours">;

export const toCard = ({ id, title, company, companyLogo, category, workplace, internship, experienceYears, salary, anywhere, cities, countries, postedAt, teamZone, coreHours }: ListedJob): JobCard =>
  ({ id, title, company, companyLogo, category, workplace, internship, experienceYears, salary, anywhere, cities, countries, postedAt, teamZone, coreHours });

/** A page of results, with only what the list shows. */
export type JobListing = Pick<JobResults, "updatedAt" | "companies" | "total" | "categories" | "matching"> & { jobs: JobCard[] };
export const toList = ({ updatedAt, companies, total, categories, matching, jobs }: JobResults): JobListing =>
  ({ updatedAt, companies, total, categories, matching, jobs: jobs.map(toCard) });

/** What premium adds to a job, as the API answers someone who has it. */
export type JobPremium = Pick<JobDetail, "applyUrl" | "fullDescription" | "founders" | "founderPosts" | "related">;

/** A job as its page has it for everyone: nothing premium, and nothing the page doesn't show. */
export type PublicJob = Pick<JobDetail, "id" | "title" | "company" | "companySlug" | "companyLogo" | "category" | "type" | "salary" | "hiresIn" | "locked" | "postedAt"
  | "workplace" | "internship" | "experienceYears" | "anywhere" | "cities" | "countries" | "regions" | "description" | "hiringContacts"> & {
  related: Omit<JobDetail["related"], "similar" | "companyRoles"> & { similar: Pick<ListedJob, "id" | "title" | "company" | "companyLogo" | "category" | "workplace" | "hiresIn" | "salary" | "postedAt">[] };
};

/** Field by field, so one added to the API later isn't sent until it's listed here. */
export const toPublicJob = (job: JobDetail): PublicJob => ({
  id: job.id, title: job.title, company: job.company, companySlug: job.companySlug, companyLogo: job.companyLogo, category: job.category, type: job.type,
  salary: job.salary, hiresIn: job.hiresIn, locked: job.locked, postedAt: job.postedAt, workplace: job.workplace, internship: job.internship,
  experienceYears: job.experienceYears, anywhere: job.anywhere, cities: job.cities, countries: job.countries, regions: job.regions,
  description: job.description, hiringContacts: job.hiringContacts,
  related: {
    companyJobs: job.related.companyJobs, categoryJobs: job.related.categoryJobs,
    similar: job.related.similar.map(({ id, title, company, companyLogo, category, workplace, hiresIn, salary, postedAt }) => ({ id, title, company, companyLogo, category, workplace, hiresIn, salary, postedAt })),
  },
});

export interface JobResults {
  updatedAt: string | null;
  /** Every company we follow, hiring now or not, whatever the filters. */
  companies: number;
  total: number;
  categories: { id: CategoryId; label: string; count: number }[];
  matching: number;
  jobs: ListedJob[];
}

export interface Country {
  code: string;
  name: string;
  /** Open jobs aimed at the country: naming it or a region it's in (worldwide ones not counted). */
  eligible: number;
}

/** Jobs on one numbered page, fetched in one request. */
export const PAGE_SIZE = 25;

export const SORTS = { newest: "Newest", pay: "Highest pay" } as const;
export type Sort = keyof typeof SORTS;

export const WORKPLACES = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" } as const;
export type Workplace = keyof typeof WORKPLACES;

export const KINDS = { job: "Jobs", internship: "Internships" } as const;
export type Kind = keyof typeof KINDS;

/** The fewest years of experience a job asks for. */
export const EXPERIENCE = { "0-1": "Entry level (0–1 years)", "2-4": "2–4 years", "5-7": "5–7 years", "8": "8+ years", unstated: "Not stated" } as const;
export type Experience = keyof typeof EXPERIENCE;
// Listed by hand: an object puts its whole-number key, "8", first.
export const EXPERIENCE_STEPS: Experience[] = ["0-1", "2-4", "5-7", "8", "unstated"];

/** The range a number of years falls in, for a link to jobs like it. */
export const experienceRange = (years: number): Experience => years <= 1 ? "0-1" : years <= 4 ? "2-4" : years <= 7 ? "5-7" : "8";

/** "Entry level", "3+ years"; null when the job doesn't say. */
export const formatExperience = (years: number | null) => years === null ? null : years === 0 ? "Entry level" : `${years}+ ${years === 1 ? "year" : "years"}`;

/** "Last hour" deliberately asks the API for two hours. */
export const POSTED = { "2h": "Last hour", "24h": "Last 24 hours", "7d": "Last 7 days" } as const;
export type Posted = keyof typeof POSTED;

/** Narrower kinds of work inside a category, as the API knows them, and what a list of them is called. */
export const TOPICS = { legal: "Legal jobs" } as const;
export type Topic = keyof typeof TOPICS;

export interface JobFilters {
  q: string;
  /** One company's jobs only, by its slug. */
  company: string;
  /** One city's jobs only: "GB-london". "GB-none" has the jobs that name the country but no city in it. */
  city: string;
  category: CategoryId | "";
  /** ISO codes of the countries the person could work from; empty for any. */
  country: string[];
  /** Only jobs open worldwide. */
  anywhere: boolean;
  /** Posted within this long; "" for any time. */
  posted: Posted | "";
  /** The workplaces ticked; none (or all) shows every job. */
  workplace: Workplace[];
  /** Only internships or only other jobs; "" for both. */
  kind: Kind | "";
  /** The amounts of experience ticked; none shows every job. */
  experience: Experience[];
  /** One narrower kind of work; "" for all. */
  topic: Topic | "";
  sort: Sort;
  /** Numbered page, from 1. */
  page: number;
}

export const NO_FILTERS: JobFilters = { q: "", company: "", city: "", category: "", country: [], anywhere: false, posted: "", workplace: [], kind: "", experience: [], topic: "", sort: "newest", page: 1 };

/** The last page of a search the API gives: 500 jobs. Filters find the rest. */
export const LAST_PAGE = 20;

/** Reads filters from the URL, dropping anything the API would reject. */
export function parseFilters(get: (key: string) => string | string[] | null | undefined): JobFilters {
  const one = (key: string) => {
    const value = get(key);
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const page = Number(one("page"));
  return {
    q: one("q").slice(0, 100),
    // One company's jobs are premium, on its own page: next.config.ts sends old addresses there.
    company: "",
    city: /^[A-Z]{2}-[a-z0-9-]{1,80}$/.test(one("city")) ? one("city") : "",
    category: CATEGORIES.find((c) => c.id === one("category"))?.id ?? "",
    country: [...new Set(one("country").toUpperCase().split(",").map((c) => c.trim()).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 50),
    anywhere: one("anywhere") === "1",
    posted: one("posted") in POSTED ? (one("posted") as Posted) : "",
    workplace: (Object.keys(WORKPLACES) as Workplace[]).filter((w) => one("workplace").split(",").includes(w)),
    kind: one("kind") === "job" || one("kind") === "internship" ? (one("kind") as Kind) : "",
    experience: EXPERIENCE_STEPS.filter((e) => one("experience").split(",").includes(e)),
    topic: one("topic") in TOPICS ? (one("topic") as Topic) : "",
    sort: one("sort") === "pay" ? "pay" : "newest",
    page: Number.isInteger(page) && page >= 1 && page <= LAST_PAGE ? page : 1,
  };
}

/** The URL query for a set of filters. Changing any filter starts again from the first page. */
export function filtersToParams({ q, company, city, category, country, anywhere, posted, workplace, kind, experience, topic, sort, page }: Partial<JobFilters>) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (company) params.set("company", company);
  if (city) params.set("city", city);
  if (category) params.set("category", category);
  if (country?.length) params.set("country", country.join(","));
  if (anywhere) params.set("anywhere", "1");
  if (posted) params.set("posted", posted);
  if (workplace?.length) params.set("workplace", workplace.join(","));
  if (kind) params.set("kind", kind);
  if (experience?.length) params.set("experience", experience.join(","));
  if (topic) params.set("topic", topic);
  if (sort && sort !== "newest") params.set("sort", sort);
  if (page && page > 1) params.set("page", String(page));
  return params;
}

export function filtersToHref(filters: Partial<JobFilters>) {
  const query = filtersToParams(filters).toString();
  return `/jobs${query ? `?${query}` : ""}`;
}

/** The API request for the filters' page of jobs. */
export function jobsApiPath({ q, company, city, category, country, anywhere, posted, workplace, kind, experience, topic, sort, page }: JobFilters, limit = PAGE_SIZE) {
  const params = new URLSearchParams({ limit: String(limit), sort });
  if (q) params.set("q", q);
  if (company) params.set("company", company);
  if (city) params.set("city", city);
  if (category) params.set("category", category);
  if (country?.length) params.set("country", country.join(","));
  if (anywhere) params.set("anywhere", "1");
  if (posted) params.set("posted", posted);
  // Every workplace ticked is the same as none: the API gives all jobs when none is named.
  if (workplace.length && workplace.length < Object.keys(WORKPLACES).length) params.set("workplace", workplace.join(","));
  if (kind) params.set("kind", kind);
  if (experience.length && experience.length < EXPERIENCE_STEPS.length) params.set("experience", experience.join(","));
  if (topic) params.set("topic", topic);
  if (page > 1) params.set("offset", String((page - 1) * PAGE_SIZE));
  return `/api/jobs?${params}`;
}

const PER = { year: "a year", month: "a month", hour: "an hour" };

/** "$120K to $160K a year", in the job's own currency. */
export function formatPay({ min, max, currency, period }: Salary) {
  const format = new Intl.NumberFormat("en", {
    style: "currency", currency, maximumFractionDigits: period === "hour" ? 2 : 0,
    ...(period !== "hour" && { notation: "compact" }),
  });
  // Two amounts can round to the same words: "$2K", not "$2K to $2K".
  const [low, high] = [format.format(min), format.format(max)];
  const range = low === high ? low : `${low} to ${high}`;
  return `${range} ${PER[period]}`;
}
