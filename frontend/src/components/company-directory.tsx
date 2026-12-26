import { ArrowRight, ChevronLeft, ChevronRight, Globe } from "lucide-react";
import Link from "next/link";
import {
  blurb, companiesApiPath, companiesHref, COMPANIES_PER_PAGE, parseCompanyFilters,
  type CompanyFilters, type CompanyResults, type ListedCompany,
} from "@/lib/companies";
import { categoryLabel, companyHref, WORKPLACES } from "@/lib/jobs";
import { CompanyBrowser } from "./company-browser";
import { CompanyLogo } from "./company-logo";
import { Mascot } from "./mascot";
import styles from "./companies.module.css";

const API = process.env.API_URL ?? "http://localhost:4000";

async function getCompanies(filters: CompanyFilters): Promise<CompanyResults | null> {
  try {
    const response = await fetch(new URL(companiesApiPath(filters), API), { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Companies API answered ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error("Could not load companies:", error);
    return null;
  }
}

const companyCount = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "company" : "companies"}`;
/** "engineering, sales and design" */
const list = (words: string[]) => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
const kind = (id: ListedCompany["categories"][number]) => categoryLabel(id).toLowerCase().replace(/\bai\b/, "AI");

export function CompanyCard({ company }: { company: ListedCompany }) {
  const [top] = company.categories;
  const extra = company.categories.length - 3;
  return (
    <li className={styles.card} data-category={top ?? "other"}>
      <div className={styles.cardHead}>
        <CompanyLogo name={company.name} src={company.logo} className={styles.logo} />
        <div className={styles.cardName}>
          <h3><Link href={companyHref(company.slug)}>{company.name}</Link></h3>
          <p>{company.workplaces.map((w) => WORKPLACES[w]).join(" · ")}</p>
        </div>
      </div>
      {company.description
        ? <p className={styles.blurb}>{blurb(company.description)}</p>
        : <p className={`${styles.blurb} ${styles.derived}`}>{company.jobs ? `Hiring for ${list(company.categories.slice(0, 3).map(kind))} roles.` : "No description found yet."}</p>}
      <ul className={styles.kinds} aria-label="Types of work">
        {company.categories.slice(0, 3).map((id) => <li key={id} data-category={id}>{categoryLabel(id)}</li>)}
        {extra > 0 && <li className={styles.moreKinds}>+{extra} more</li>}
      </ul>
      <div className={styles.cardFoot}>
        {company.jobs
          ? <span className={styles.count}><strong>{company.jobs.toLocaleString("en")}</strong> open {company.jobs === 1 ? "role" : "roles"}</span>
          : <span className={styles.quiet}>No recent openings</span>}
        {company.anywhere && <span className={styles.worldwide}><Globe size={14} aria-hidden /> Worldwide roles</span>}
        <ArrowRight size={18} className={styles.arrow} aria-hidden />
      </div>
    </li>
  );
}

function pageNumbers(current: number, pages: number) {
  const shown = [...new Set([1, pages, current - 1, current, current + 1].filter((n) => n >= 1 && n <= pages))].sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  shown.forEach((n, i) => {
    if (i > 0 && n - shown[i - 1] > 1) items.push(n - shown[i - 1] === 2 ? n - 1 : "gap");
    items.push(n);
  });
  return items;
}

function Pages({ filters, total }: { filters: CompanyFilters; total: number }) {
  const pages = Math.ceil(total / COMPANIES_PER_PAGE);
  if (pages < 2) return null;
  const current = Math.min(filters.page, pages);
  const href = (page: number) => companiesHref({ ...filters, page });
  return (
    <nav className={styles.pagination} aria-label="Company pages">
      {current > 1 ? <Link href={href(current - 1)} scroll={false} aria-label="Previous page"><ChevronLeft size={18} aria-hidden /></Link> : <span aria-hidden="true"><ChevronLeft size={18} /></span>}
      {pageNumbers(current, pages).map((n, i) => n === "gap"
        ? <span key={`gap${i}`} aria-hidden="true">…</span>
        : <Link key={n} href={href(n)} scroll={false} aria-current={n === current ? "page" : undefined} aria-label={`Page ${n}`}>{n}</Link>)}
      {current < pages ? <Link href={href(current + 1)} scroll={false} aria-label="Next page"><ChevronRight size={18} aria-hidden /></Link> : <span aria-hidden="true"><ChevronRight size={18} /></span>}
    </nav>
  );
}

export async function CompanyDirectory({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = parseCompanyFilters((key) => params[key]);
  const results = await getCompanies(filters);

  if (!results) {
    return (
      <div className={styles.empty}>
        <h3>The company list didn’t load</h3>
        <p>We couldn’t reach it just now. Wait a moment, then try again.</p>
        <a className="button" href={companiesHref(filters)}>Try again</a>
      </div>
    );
  }

  const first = (filters.page - 1) * COMPANIES_PER_PAGE;
  return (
    <CompanyBrowser filters={filters} results={results}>
      {results.companies.length === 0 ? (
        <div className={styles.empty}>
          <Mascot mood="search" className={styles.emptyMascot} />
          <h3>No companies match that yet</h3>
          <p>{filters.q ? `None of the companies we track is called “${filters.q}”.` : "No company is hiring for this type of work right now."}</p>
          <Link className="button" href="/companies" scroll={false}>Show all companies</Link>
        </div>
      ) : (
        <>
          <p className={styles.showing}>
            {results.total > results.companies.length
              ? `Showing ${(first + 1).toLocaleString("en")}–${(first + results.companies.length).toLocaleString("en")} of ${companyCount(results.total)}`
              : companyCount(results.total)}
          </p>
          <ul className={styles.grid}>
            {results.companies.map((company) => <CompanyCard key={company.slug} company={company} />)}
          </ul>
          <Pages filters={filters} total={results.total} />
        </>
      )}
    </CompanyBrowser>
  );
}
