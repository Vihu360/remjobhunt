"use client";

import Link from "next/link";
import { number } from "@/lib/insights";
import type { CityDetail } from "@/lib/places";
import { CompanyLogo } from "./company-logo";
import styles from "./places.module.css";

export function HiringCompanies({ place, where, jobsHref }: { place: Pick<CityDetail, "companies" | "hiring">; where: string; jobsHref: string }) {
  return (
    <section>
      <h2>Companies hiring in {where}</h2>
      <p>{place.companies > place.hiring.length ? `The ${place.hiring.length} with the most open jobs there, out of ${number(place.companies)}.` : "Those with the most open jobs there come first."}</p>
      <ul className={styles.companies}>
        {place.hiring.map((c) => (
          <li key={c.slug}>
            <Link href={`${jobsHref}&company=${encodeURIComponent(c.slug)}`} prefetch={false}>
              <CompanyLogo name={c.name} src={c.logo} className={styles.logo} />
              <span><strong>{c.name}</strong><small>{number(c.jobs)} open {c.jobs === 1 ? "job" : "jobs"}</small></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
