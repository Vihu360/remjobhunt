"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { track } from "@/lib/analytics";
import { companiesHref, COMPANY_SORTS, type CompanyFilters, type CompanyResults, type CompanySort } from "@/lib/companies";
import { startProgress, useListLoading } from "@/lib/progress";
import { FilterSelect } from "./filter-select";
import { CompanyCardsSkeleton } from "./skeleton";
import styles from "./companies.module.css";

/** Types of work shown as chips before "more". */
const CHIPS = 8;

/** Search, type of work and sort for the company directory. The cards are passed in. */
export function CompanyBrowser({ filters, total, all, categories, count, waiting, children }: Pick<CompanyResults, "total" | "all" | "categories"> & { filters: CompanyFilters; /** Cards on this page. */ count: number; /** The cards for these filters are on their way. */ waiting: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [list, loading] = useListLoading<HTMLDivElement>(companiesHref(filters));
  const [shown, setShown] = useOptimistic(filters);
  const [allKinds, setAllKinds] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Keeps the box in step with the URL (back button), unless someone is typing in it.
  useEffect(() => {
    if (search.current && document.activeElement !== search.current) search.current.value = filters.q;
  }, [filters.q]);

  // One event once the choices settle, with what they found: not one for every letter typed.
  const changed = useRef(false);
  const { q, category, sort } = filters;
  useEffect(() => {
    if (!changed.current) return;
    const settled = setTimeout(() => {
      changed.current = false;
      track("companies_filtered", { query: q, category, sort, results: total });
    }, 1500);
    return () => clearTimeout(settled);
  }, [q, category, sort, total]);

  function update(change: Partial<CompanyFilters>) {
    clearTimeout(timer.current);
    const next = { ...shown, q: search.current?.value.trim() ?? shown.q, ...change, page: 1 };
    changed.current = true;
    startProgress(companiesHref(next));
    startTransition(() => {
      setShown(next);
      router.replace(companiesHref(next), { scroll: false });
    });
  }

  // The types with the most companies, plus the one picked; the rest wait behind "more".
  const biggest = new Set([...categories].sort((a, b) => b.count - a.count).slice(0, CHIPS).map((c) => c.id));
  const kinds = allKinds ? categories : categories.filter((c) => biggest.has(c.id) || c.id === shown.category);
  const hidden = categories.length - kinds.length;
  return (
    <>
      <div className={styles.controls}>
        <form className={styles.search} role="search" onSubmit={(e) => { e.preventDefault(); update({}); }}>
          <Search size={19} aria-hidden />
          <label className="visually-hidden" htmlFor="company-search">Search companies</label>
          <input
            ref={search} id="company-search" type="search" name="q" defaultValue={filters.q} maxLength={100}
            placeholder="Search companies by name" autoComplete="off"
            onChange={() => { clearTimeout(timer.current); timer.current = setTimeout(() => update({}), 300); }}
          />
          {shown.q && (
            <button type="button" aria-label="Clear the search" onClick={() => { if (search.current) search.current.value = ""; update({ q: "" }); }}>
              <X size={17} aria-hidden />
            </button>
          )}
        </form>
        <div className={styles.sort}>
          <label htmlFor="company-sort">Sort by</label>
          <FilterSelect
            id="company-sort" className={styles.sortSelect} value={shown.sort}
            onChange={(v) => v && update({ sort: v as CompanySort })}
            options={Object.entries(COMPANY_SORTS).map(([value, label]) => ({ value, label }))}
          />
        </div>
      </div>

      <div className={styles.chips} role="group" aria-label="Type of work">
        <button type="button" aria-pressed={shown.category === ""} onClick={() => update({ category: "" })}>
          All companies <span>{all.toLocaleString("en")}</span>
        </button>
        {kinds.map((c) => (
          <button key={c.id} type="button" data-category={c.id} aria-pressed={shown.category === c.id}
            onClick={() => update({ category: shown.category === c.id ? "" : c.id })}>
            <i aria-hidden="true" />{c.label} <span>{c.count.toLocaleString("en")}</span>
          </button>
        ))}
        {(hidden > 0 || allKinds) && (
          <button type="button" className={styles.moreChips} aria-expanded={allKinds} onClick={() => setAllKinds(!allKinds)}>
            {allKinds ? "Fewer" : `+${hidden} more`}
          </button>
        )}
      </div>

      <div ref={list} className={styles.results}>{loading || pending || waiting ? <CompanyCardsSkeleton count={count || 9} /> : children}</div>
    </>
  );
}
