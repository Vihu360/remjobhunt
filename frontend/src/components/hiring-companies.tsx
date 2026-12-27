"use client";

import Link from "next/link";
import { number } from "@/lib/insights";
import { companyHref } from "@/lib/jobs";
import type { CityDetail } from "@/lib/places";
import { useUnlocked } from "@/lib/unlocked";
import { CompanyLogo } from "./company-logo";
import { PremiumWall } from "./premium-wall";
import styles from "./places.module.css";

/** Who's hiring in a place: how many for everyone, which ones with premium. `path` is the place at the API. */
export function HiringCompanies({ companies, where, path }: { companies: number; where: string; path: string }) {
  const { data, ...state } = useUnlocked<Pick<CityDetail, "hiring">>(path, true);
  const hiring = data?.hiring;
  return (
    <section>
      <h2>Companies hiring in {where}</h2>
      {!hiring ? (
        <PremiumWall {...state} source="place_companies" title={`${number(companies)} ${companies === 1 ? "company is" : "companies are"} hiring here`}
          text="Premium shows you which ones, with every open role at each." />
      ) : (
        <>
          <p>{companies > hiring.length ? `The ${hiring.length} with the most open jobs there, out of ${number(companies)}.` : "Those with the most open jobs there come first."}</p>
          <ul className={styles.companies}>
            {hiring.map((c) => (
              <li key={c.slug}>
                <Link href={companyHref(c.slug)} prefetch={false}>
                  <CompanyLogo name={c.name} src={c.logo} className={styles.logo} />
                  <span><strong>{c.name}</strong><small>{number(c.jobs)} open {c.jobs === 1 ? "job" : "jobs"}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
