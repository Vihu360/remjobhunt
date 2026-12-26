import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HiringCompanies } from "@/components/hiring-companies";
import { infoMetadata } from "@/components/info-page";
import info from "@/components/info-page.module.css";
import { PlaceFinder } from "@/components/place-finder";
import { cityFilter, cityLinks, countryLink, countryText, Crumbs, placeFacts, PlaceShell } from "@/components/place-page";
import { PlaceSkeleton } from "@/components/place-skeleton";
import styles from "@/components/places.module.css";
import { getCountry, getPlaces } from "@/lib/cached";
import { number } from "@/lib/insights";
import { filtersToHref } from "@/lib/jobs";
import { MIN_COMPANIES, placeHref, type CountryDetail, type Places } from "@/lib/places";
import { SITE_NAME } from "@/lib/site";

/** A continent ("europe") or a country ("germany"). */
async function getPlace(slug: string) {
  const places = await getPlaces();
  if (!places) throw new Error("The places didn’t load.");
  const continent = places.continents.find((c) => c.id === slug);
  if (continent) return { places, continent };
  const country = await getCountry(slug);
  return country && { places, country };
}

export async function generateMetadata({ params }: PageProps<"/places/[place]">): Promise<Metadata> {
  const place = await getPlace((await params).place);
  if (!place) notFound();
  if (place.continent) {
    const { id, name, jobs, companies } = place.continent;
    return infoMetadata(placeHref(id), `Jobs in ${name} by Country and City · ${SITE_NAME}`,
      `${number(jobs)} open jobs at ${number(companies)} companies in ${name}, by country and city. Remote, hybrid and on-site, updated every hour.`);
  }
  const { slug, code, name, jobs, companies } = place.country;
  return {
    ...infoMetadata(placeHref(slug), `Jobs in ${name}: Companies Hiring by City · ${SITE_NAME}`,
      `${number(jobs)} open jobs at ${number(companies)} companies hiring in ${countryText(code)}, by city. Remote, hybrid and on-site, updated every hour.`),
    ...(companies < MIN_COMPANIES && { robots: { index: false, follow: true } }),
  };
}

export default function PlacePage({ params }: PageProps<"/places/[place]">) {
  return <PlaceShell><Suspense fallback={<PlaceSkeleton />}><Place params={params} /></Suspense></PlaceShell>;
}

async function Place({ params }: { params: PageProps<"/places/[place]">["params"] }) {
  const place = await getPlace((await params).place);
  if (!place) notFound();
  return place.continent ? <Continent places={place.places} continent={place.continent} /> : <Country places={place.places} country={place.country} />;
}

function Continent({ places, continent }: { places: Places; continent: Places["continents"][number] }) {
  const countries = places.countries.filter((c) => c.continent === continent.id);
  return (
    <>
      <Crumbs trail={[["Home", "/"], ["Jobs by place", "/places"], [continent.name, placeHref(continent.id)]]} />
      <h1>Jobs in {continent.name}</h1>
      <p className={info.lead}>{number(continent.companies)} companies are hiring in {continent.name} right now, with {number(continent.jobs)} open jobs posted in the last {places.days} days. {number(continent.remote)} of the jobs are remote.</p>
      <PlaceFinder placeholder={`Find a country or city in ${continent.name}`} groups={[
        { id: "countries", title: "By country", note: "Open jobs that name the country.", links: countries.map(countryLink) },
        { id: "cities", title: "By city", note: "Cities where at least five companies are hiring.", links: cityLinks(places.cities, countries) },
      ]} />
    </>
  );
}

function Country({ places, country }: { places: Places; country: CountryDetail }) {
  const { code, name, slug, cities, withoutCity } = country;
  const where = countryText(code);
  const continent = places.continents.find((c) => c.id === country.continent);
  return (
    <>
      <Crumbs trail={[["Home", "/"], ["Jobs by place", "/places"], ...(continent ? [[continent.name, placeHref(continent.id)] as [string, string]] : []), [name, placeHref(slug)]]} />
      <h1>Jobs in {where}</h1>
      <p className={info.lead}>{placeFacts(country, where)}</p>
      <div className={styles.actions}>
        <Link className="button" href={filtersToHref({ country: [code] })}>See all jobs open to {where}</Link>
        {withoutCity > 0 && <Link href={cityFilter(code, "none")}>{number(withoutCity)} {withoutCity === 1 ? "job names" : "jobs name"} no city</Link>}
      </div>
      {cities.length > 0 && (
        <PlaceFinder placeholder={`Find a city in ${where}`} groups={[
          { id: "cities", title: "By city", note: "Cities where at least five companies are hiring.", links: cityLinks(cities, [country], false) },
        ]} />
      )}
      <HiringCompanies place={{ companies: country.companies, hiring: country.hiring }} where={where} jobsHref={filtersToHref({ country: [code] })} />
    </>
  );
}
