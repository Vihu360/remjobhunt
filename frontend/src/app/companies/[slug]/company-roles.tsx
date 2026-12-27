"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { FilterSelect } from "@/components/filter-select";
import { JobList } from "@/components/job-board";
import { JobCardsSkeleton } from "@/components/skeleton";
import type { CompanyDetail } from "@/lib/companies";
import { jobsApiPath, LAST_PAGE, NO_FILTERS, PAGE_SIZE, toList, type CategoryId, type JobResults } from "@/lib/jobs";
import { useUnlocked } from "@/lib/unlocked";
import styles from "./page.module.css";

/** A company's open roles, a page at a time. Asked for by the browser of someone with premium. */
export function CompanyRoles({ company, category, setCategory }: { company: CompanyDetail; category: CategoryId | ""; setCategory: (id: CategoryId | "") => void }) {
  const [at, setAt] = useState({ category, page: 1 });
  // Another type of work starts from its first page.
  const page = at.category === category ? at.page : 1;
  const top = useRef<HTMLDivElement>(null);
  const filters = { ...NO_FILTERS, company: company.slug, category, page };
  const { data, failed, retry } = useUnlocked<JobResults>(jobsApiPath(filters), company.jobs > 0);
  const count = category ? company.categories.find((c) => c.id === category)?.count ?? 0 : company.jobs;
  const pages = Math.min(LAST_PAGE, Math.ceil(count / PAGE_SIZE));
  const turn = (to: number) => { setAt({ category, page: to }); top.current?.scrollIntoView({ block: "start" }); };

  return (
    <section id="roles" className={styles.roles} aria-labelledby="roles-title" ref={top}>
      <div className={styles.rolesHead}>
        <h2 id="roles-title">Open roles at {company.name}</h2>
        {company.categories.length > 1 && (
          <div className={styles.kind}>
            <label htmlFor="role-kind">Type of work</label>
            <FilterSelect id="role-kind" className={styles.kindSelect} value={category} onChange={(v) => setCategory(v as CategoryId | "")}
              options={[{ value: "", label: "All types" }, ...company.categories.map((c) => ({ value: c.id, label: `${c.label} (${c.count.toLocaleString("en")})` }))]} />
          </div>
        )}
      </div>
      {company.jobs === 0 ? (
        <div className={styles.none}><p>{company.name} has no recent openings. New roles show up here once we find them.</p></div>
      ) : failed ? (
        <div className={styles.none}>
          <p>The roles didn’t load. If you’ve opened a lot of pages, wait a while first.</p>
          <button type="button" className="button" onClick={retry}>Try again</button>
        </div>
      ) : data ? <JobList results={toList(data)} filters={filters} preview /> : <JobCardsSkeleton count={Math.min(count, 9)} preview />}
      {pages > 1 && (
        <nav className={styles.pager} aria-label="Pages of roles">
          <button type="button" disabled={page <= 1} onClick={() => turn(page - 1)}><ChevronLeft size={18} aria-hidden /> Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => turn(page + 1)}>Next <ChevronRight size={18} aria-hidden /></button>
        </nav>
      )}
    </section>
  );
}
