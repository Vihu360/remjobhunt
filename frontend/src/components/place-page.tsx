import Link from "next/link";
import type { Metadata } from "next";
import { cache, type ReactNode } from "react";
import { apiFetch } from "@/lib/api";
import { countryInText, listed, number, share } from "@/lib/insights";
import { filtersToHref } from "@/lib/jobs";
import { placeHref, type CityCount, type CityDetail, type CountryDetail, type CountryPlace, type Places } from "@/lib/places";
import { SITE_NAME } from "@/lib/site";
import { breadcrumbLd } from "@/lib/structured-data";
import { CompanyLogo } from "./company-logo";
import { JsonLd } from "./json-ld";
import type { PlaceLink } from "./place-finder";
import { SiteFooter, SiteHeader } from "./site-header";
import info from "./info-page.module.css";
import styles from "./places.module.css";

/** Null for a place without jobs; throws when the API can't be reached. */
async function read<T>(path: string): Promise<T | null> {
  const response = await apiFetch(path);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
}
export const getPlaces = cache(() => read<Places>("/api/places").then((places) => places!));
export const getCountry = cache((slug: string) => read<CountryDetail>(`/api/places/${encodeURIComponent(slug)}`));
export const getCity = cache((country: string, city: string) => read<CityDetail>(`/api/places/${encodeURIComponent(country)}/${encodeURIComponent(city)}`));

export const NOT_FOUND: Metadata = { title: `No jobs there right now · ${SITE_NAME}`, robots: { index: false } };

export const PlaceShell = ({ children }: { children: ReactNode }) => (
  <>
    <SiteHeader />
    <main className={info.page}>{children}</main>
    <SiteFooter />
  </>
);

/** The way down to this page, on it and for search engines. The last is the page itself. */
export function Crumbs({ trail }: { trail: [name: string, path: string][] }) {
  return (
    <>
      <nav aria-label="Breadcrumb" className={info.crumbs}>
        {trail.map(([name, path], i) => i < trail.length - 1
          ? <span key={path}><Link href={path}>{name}</Link> <span aria-hidden>›</span></span>
          : <span key={path} aria-current="page">{name}</span>)}
      </nav>
      <JsonLd data={breadcrumbLd(trail)} />
    </>
  );
}

export const countryLink = (c: CountryPlace): PlaceLink => ({ href: placeHref(c.slug), name: c.name, count: c.jobs });
/** Cities whose country is listed too, each linked to its page. */
export function cityLinks(cities: CityCount[], countries: { code: string; slug: string; name: string }[], detail = true): PlaceLink[] {
  const byCode = new Map(countries.map((c) => [c.code, c]));
  return cities.flatMap((c) => {
    const country = byCode.get(c.country);
    return country ? [{ href: placeHref(country.slug, c.slug), name: c.name, ...(detail && { detail: country.name }), count: c.jobs }] : [];
  });
}

const kind = (label: string) => label.toLowerCase().replace(/\bai\b/, "AI").replace(" & ", " and ");

/** The place's hiring in a few sentences, for a visitor or an answer engine. */
export function placeFacts(place: CountryDetail | CityDetail, where: string) {
  const { jobs, companies, remote, categories, hiring, days } = place;
  return [
    `${number(companies)} ${companies === 1 ? "company is" : "companies are"} hiring in ${where} right now, with ${number(jobs)} open ${jobs === 1 ? "job" : "jobs"} posted in the last ${days} days.`,
    remote ? `${share(remote, jobs)} of the jobs are remote.`.replace(/^under/, "Under") : "",
    categories.length > 2 ? `Most are in ${listed(categories.slice(0, 3).map((c) => kind(c.label)))}.` : "",
    hiring.length > 2 ? `${listed(hiring.slice(0, 3).map((c) => c.name))} have the most openings.` : "",
  ].filter(Boolean).join(" ");
}

export function HiringCompanies({ place, where, jobsHref }: { place: CountryDetail | CityDetail; where: string; jobsHref: string }) {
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

export const cityFilter = (code: string, slug: string) => filtersToHref({ city: `${code}-${slug}` });
export const countryText = (code: string) => countryInText(code);
