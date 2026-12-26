"use client";

import { LoaderCircle, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { track } from "@/lib/analytics";
import { CATEGORIES, filtersToHref, NO_FILTERS, parseFilters, type JobFilters } from "@/lib/jobs";
import { startProgress } from "@/lib/progress";
import { FilterSelect } from "./filter-select";
import styles from "./search-form.module.css";

/** Search that follows the filters in the URL. Needs a Suspense boundary. */
export function UrlSearchForm() {
  const params = useSearchParams();
  const filters = parseFilters((key) => params.get(key));
  return <SearchForm key={`${filters.q}|${filters.category}`} filters={filters} />;
}

export function SearchForm({ filters = NO_FILTERS }: { filters?: JobFilters }) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [category, setCategory] = useState(filters.category);

  return (
    <form
      action="/jobs"
      role="search"
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const typed = parseFilters((key) => String(data.get(key) ?? ""));
        track("search_submitted", { query: typed.q, category });
        // A new search keeps the country, pay and sort already chosen, and starts from the first page.
        const href = filtersToHref({ ...filters, q: typed.q, category, page: 1 });
        startProgress(href);
        startSearch(() => router.push(href));
      }}
    >
      {/* Without JavaScript, the other filters still go along. */}
      {filters.country.length > 0 && <input type="hidden" name="country" value={filters.country.join(",")} />}
      {filters.anywhere && <input type="hidden" name="anywhere" value="1" />}
      {filters.posted && <input type="hidden" name="posted" value={filters.posted} />}
      {filters.sort !== "newest" && <input type="hidden" name="sort" value={filters.sort} />}
      <div className={styles.field}>
        <label htmlFor="search-q">Role, skill or company</label>
        <input id="search-q" name="q" type="search" maxLength={100} defaultValue={filters.q} placeholder="Job title, skill or company" autoComplete="off" />
      </div>
      <div className={styles.field}>
        <label htmlFor="search-category">Type of work</label>
        <FilterSelect
          id="search-category" name="category" className={styles.select}
          value={category} onChange={(v) => setCategory(v as JobFilters["category"])}
          options={[{ value: "", label: "All types" }, ...CATEGORIES.map((c) => ({ value: c.id, label: c.label }))]}
        />
      </div>
      <button className="button" aria-busy={searching}>
        {searching ? <LoaderCircle size={19} className="animate-spin" aria-hidden /> : <Search size={19} aria-hidden />} Search jobs
      </button>
    </form>
  );
}
