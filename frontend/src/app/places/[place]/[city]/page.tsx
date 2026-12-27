import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HiringCompanies } from "@/components/hiring-companies";
import { infoMetadata } from "@/components/info-page";
import info from "@/components/info-page.module.css";
import { cityFilter, countryText, Crumbs, getCity, placeFacts, PlaceShell } from "@/components/place-page";
import { PlaceSkeleton } from "@/components/place-skeleton";
import styles from "@/components/places.module.css";
import { number } from "@/lib/insights";
import { placeHref } from "@/lib/places";
import { SITE_NAME } from "@/lib/site";

type Params = PageProps<"/places/[place]/[city]">["params"];

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { place, city: slug } = await params;
  const city = await getCity(place, slug);
  if (!city) notFound();
  return infoMetadata(placeHref(place, slug), `Jobs in ${city.name}, ${city.country.name}: Companies Hiring Now · ${SITE_NAME}`,
    `${number(city.jobs)} open jobs at ${number(city.companies)} companies hiring in ${city.name}, ${city.country.name}. Remote, hybrid and on-site, updated every hour.`);
}

export default function CityPage({ params }: PageProps<"/places/[place]/[city]">) {
  return <PlaceShell><Suspense fallback={<PlaceSkeleton />}><City params={params} /></Suspense></PlaceShell>;
}

async function City({ params }: { params: Params }) {
  const { place, city: slug } = await params;
  const city = await getCity(place, slug);
  if (!city) notFound();
  const { country, others } = city;
  const jobsHref = cityFilter(country.code, slug);
  return (
    <>
      <Crumbs trail={[["Home", "/"], ["Jobs by place", "/places"], [country.name, placeHref(country.slug)], [city.name, placeHref(country.slug, slug)]]} />
      <h1>Jobs in {city.name}</h1>
      <p className={info.lead}>{placeFacts(city, `${city.name}, ${country.name}`)}</p>
      <div className={styles.actions}><Link className="button" href={jobsHref}>See {city.jobs === 1 ? "the job" : `all ${number(city.jobs)} jobs`} in {city.name}</Link></div>
      <HiringCompanies companies={city.companies} where={city.name} path={`/api/places/${encodeURIComponent(city.country.slug)}/${encodeURIComponent(city.slug)}`} />
      {others.length > 0 && (
        <nav className={info.links} aria-label={`Other cities in ${country.name}`}>
          {others.map((c) => <Link key={c.slug} href={placeHref(country.slug, c.slug)} prefetch={false}>{c.name}</Link>)}
          <Link href={placeHref(country.slug)}>All of {countryText(country.code)}</Link>
        </nav>
      )}
    </>
  );
}
