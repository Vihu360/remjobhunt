"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { blurb, companiesApiPath, companiesHref, COMPANIES_PER_PAGE, LAST_COMPANY_PAGE, parseCompanyFilters, type CompanyFilters, type CompanyResults } from "@/lib/companies";
import { useUnlocked } from "@/lib/unlocked";
import { CompanyBrowser } from "./company-browser";
import { CompanyCard } from "./company-card";
import { Mascot } from "./mascot";
import { PremiumWall } from "./premium-wall";
import { CompanyDirectorySkeleton } from "./skeleton";
import styles from "./companies.module.css";

const companyCount = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "company" : "companies"}`;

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
  const pages = Math.min(LAST_COMPANY_PAGE, Math.ceil(total / COMPANIES_PER_PAGE));
  if (pages < 2) return null;
  const current = Math.min(filters.page, pages);
  const href = (page: number) => companiesHref({ ...filters, page });
  return (
    <>
      <nav className={styles.pagination} aria-label="Company pages">
        {current > 1 ? <Link href={href(current - 1)} scroll={false} aria-label="Previous page"><ChevronLeft size={18} aria-hidden /></Link> : <span aria-hidden="true"><ChevronLeft size={18} /></span>}
        {pageNumbers(current, pages).map((n, i) => n === "gap"
          ? <span key={`gap${i}`} aria-hidden="true">…</span>
          : <Link key={n} href={href(n)} scroll={false} aria-current={n === current ? "page" : undefined} aria-label={`Page ${n}`}>{n}</Link>)}
        {current < pages ? <Link href={href(current + 1)} scroll={false} aria-label="Next page"><ChevronRight size={18} aria-hidden /></Link> : <span aria-hidden="true"><ChevronRight size={18} /></span>}
      </nav>
      {current === LAST_COMPANY_PAGE && <p className={styles.showing}>That’s as far as a search goes. Search by name or pick a type of work to find more.</p>}
    </>
  );
}

/** The directory, for someone with premium. Asked for by their browser: the page itself is the same for everyone. */
export function CompanyDirectory() {
  const params = useSearchParams();
  const filters = parseCompanyFilters((key) => params.get(key));
  const { data, ...state } = useUnlocked<CompanyResults>(companiesApiPath(filters), true);
  // What was found last stays, dimmed to placeholders, while the next page or search comes: the search box keeps its place.
  const [last, setLast] = useState<CompanyResults | null>(null);
  if (data && data !== last) setLast(data);
  const results = data ?? (state.waiting ? last : null);

  if (!results) {
    if (state.waiting) return <CompanyDirectorySkeleton />;
    return (
      <PremiumWall {...state} source="companies" title="The company list comes with premium"
        text="Search every company we track, see what each one does and which roles it has open, and go straight to its website and careers page." />
    );
  }

  const first = (filters.page - 1) * COMPANIES_PER_PAGE;
  return (
    <CompanyBrowser filters={filters} total={results.total} all={results.all} categories={results.categories} count={results.companies.length} waiting={!data}>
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
            {results.companies.map((company) => <CompanyCard key={company.slug} company={{ ...company, description: company.description && blurb(company.description) }} />)}
          </ul>
          <Pages filters={filters} total={results.total} />
        </>
      )}
    </CompanyBrowser>
  );
}
