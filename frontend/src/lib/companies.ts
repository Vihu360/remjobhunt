import { CATEGORIES, type CategoryId, type Workplace } from "./jobs";

/** A company in the directory: what it does, and what its open jobs have in common. */
export interface ListedCompany {
  slug: string;
  name: string;
  logo: string | null;
  /** The start of what the company says it does: lines of plain text. Null when none was found. */
  description: string | null;
  /** 0 for a company with no recent openings. */
  jobs: number;
  /** Its types of work, most jobs first. */
  categories: CategoryId[];
  workplaces: Workplace[];
  /** Some of its jobs are open to people anywhere. */
  anywhere: boolean;
  /** Null without jobs. */
  latestPostedAt: string | null;
}

export interface CompanyResults {
  total: number;
  /** Companies matching the search, whatever their type of work. */
  all: number;
  /** Companies per type of work, for the same search. */
  categories: { id: CategoryId; label: string; count: number }[];
  companies: ListedCompany[];
}

/** A company, as the API answers someone with premium. */
export interface CompanyDetail {
  slug: string;
  name: string;
  logo: string | null;
  /** What the company says it does, one paragraph (or "• item") a line. Empty when none was found. */
  description: string[];
  website: string | null;
  careersUrl: string | null;
  jobs: number;
  /** Jobs open to people anywhere. */
  anywhere: number;
  /** Jobs that publish pay, and the yearly range of those paid in US dollars. */
  paid: number;
  usdPay: { min: number; max: number } | null;
  latestPostedAt: string | null;
  categories: { id: CategoryId; label: string; count: number }[];
  workplaces: { id: Workplace; count: number }[];
  /** Countries its jobs name most, with how many name each. */
  countries: { code: string; count: number }[];
}

/** What everyone sees of a company. */
export type CompanyStub = Pick<CompanyDetail, "slug" | "name" | "logo" | "jobs">;

export const money = (n: number) => `$${Math.round(n / 1000)}K`;
export const roles = (n: number) => `${n.toLocaleString("en")} open ${n === 1 ? "role" : "roles"}`;

export const COMPANY_SORTS = { jobs: "Most open roles", newest: "Recently hiring", name: "A to Z" } as const;
export type CompanySort = keyof typeof COMPANY_SORTS;

/** Companies on one page of the directory. */
export const COMPANIES_PER_PAGE = 24;
/** The last page of a search the API gives. */
export const LAST_COMPANY_PAGE = 20;

export interface CompanyFilters {
  q: string;
  category: CategoryId | "";
  sort: CompanySort;
  page: number;
}

export function parseCompanyFilters(get: (key: string) => string | string[] | null | undefined): CompanyFilters {
  const one = (key: string) => {
    const value = get(key);
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const page = Number(one("page"));
  return {
    q: one("q").slice(0, 100),
    category: CATEGORIES.find((c) => c.id === one("category"))?.id ?? "",
    sort: one("sort") in COMPANY_SORTS ? (one("sort") as CompanySort) : "jobs",
    page: Number.isInteger(page) && page >= 1 && page <= LAST_COMPANY_PAGE ? page : 1,
  };
}

export function companiesHref({ q, category, sort, page }: Partial<CompanyFilters>) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (sort && sort !== "jobs") params.set("sort", sort);
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/companies${query ? `?${query}` : ""}`;
}

export function companiesApiPath({ q, category, sort, page }: CompanyFilters) {
  const params = new URLSearchParams({ sort, limit: String(COMPANIES_PER_PAGE), offset: String((page - 1) * COMPANIES_PER_PAGE) });
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  return `/api/companies?${params}`;
}

/** The first sentence or two of a description, for a card: whole sentences up to about `max` characters. */
export function blurb(description: string, max = 170) {
  const text = description.split("\n").filter((line) => !line.startsWith("•")).join(" ").trim();
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
  let out = "";
  for (const sentence of sentences) {
    if ((out + sentence).length > max) break;
    out += sentence;
  }
  return out.trim() || `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}
