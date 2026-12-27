"use client";

import { BriefcaseBusiness } from "lucide-react";
import { CompanyLogo } from "@/components/company-logo";
import { JsonLd } from "@/components/json-ld";
import { PremiumWall } from "@/components/premium-wall";
import { roles, type CompanyDetail, type CompanyStub } from "@/lib/companies";
import { breadcrumbLd } from "@/lib/structured-data";
import { useUnlocked } from "@/lib/unlocked";
import { CompanyDetails } from "./company-details";
import { CompanySkeleton } from "./company-skeleton";
import styles from "./page.module.css";

/** A company's page: its name, logo and how many roles it has for everyone, the rest once premium brings it. */
export function CompanyView({ company }: { company: CompanyStub }) {
  const { data, ...state } = useUnlocked<CompanyDetail>(`/api/companies/${encodeURIComponent(company.slug)}`, true);
  if (data) return <CompanyDetails company={data} />;
  if (state.waiting) return <CompanySkeleton />;
  return (
    <section className={styles.summary} data-category="other" aria-labelledby="company-name">
      <JsonLd data={breadcrumbLd([["Home", "/"], ["Companies", "/companies"], [company.name, `/companies/${encodeURIComponent(company.slug)}`]])} />
      <div className={styles.identity}>
        <CompanyLogo name={company.name} src={company.logo} className={styles.mark} />
        <div><h1 id="company-name">{company.name}</h1></div>
      </div>
      <ul className={styles.chips} aria-label="Hiring at a glance">
        <li><BriefcaseBusiness size={18} aria-hidden /> {company.jobs ? roles(company.jobs) : "No recent openings"}</li>
      </ul>
      <PremiumWall {...state} source="company_page" title={`See everything about ${company.name}`}
        text={`Premium opens ${company.jobs ? "every open role here in one list, " : ""}what the company does, where it hires, and its website and careers page.`} />
    </section>
  );
}
