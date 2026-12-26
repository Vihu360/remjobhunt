"use client";

import { ArrowRight, Globe } from "lucide-react";
import Link from "next/link";
import type { ListedCompany } from "@/lib/companies";
import { categoryLabel, companyHref, WORKPLACES } from "@/lib/jobs";
import { CompanyLogo } from "./company-logo";
import styles from "./companies.module.css";

/** "engineering, sales and design" */
const list = (words: string[]) => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
const kind = (id: ListedCompany["categories"][number]) => categoryLabel(id).toLowerCase().replace(/\bai\b/, "AI");

/** A company in the directory. Its `description` is already cut to what fits. Rendered on the server; a client component so the page's data holds the company, not its markup. */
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
        ? <p className={styles.blurb}>{company.description}</p>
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
