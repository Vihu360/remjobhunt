import { Suspense } from "react";
import Link from "next/link";
import { infoMetadata } from "@/components/info-page";
import info from "@/components/info-page.module.css";
import { PlaceFinder } from "@/components/place-finder";
import { cityLinks, countryLink, Crumbs, PlaceShell } from "@/components/place-page";
import { PlacesSkeleton } from "@/components/place-skeleton";
import { getPlaces } from "@/lib/cached";
import { number } from "@/lib/insights";
import { filtersToHref } from "@/lib/jobs";
import { LANDINGS } from "@/lib/landing";
import { placeHref } from "@/lib/places";
import { SITE_NAME } from "@/lib/site";

export const metadata = infoMetadata("/places", `Jobs by Country, City and Continent · ${SITE_NAME}`,
  "Find open jobs by country, city or continent, or remote jobs by the country they hire in, and see which companies are hiring there. Updated every hour.");

export default function PlacesPage() {
  return (
    <PlaceShell>
      <Crumbs trail={[["Home", "/"], ["Jobs by place", "/places"]]} />
      <h1>Find jobs by place</h1>
      <Suspense fallback={<PlacesSkeleton />}><AllPlaces /></Suspense>
    </PlaceShell>
  );
}

async function AllPlaces() {
  const places = await getPlaces();
  if (!places?.jobs) return <p className={info.note}>The places didn’t load just now. Wait a moment, then reload the page.</p>;
  // A country with its own remote page goes there; the rest to the list, filtered.
  const remotePages = new Map(LANDINGS.filter((l) => l.lang === "en" && l.countries.length === 1).map((l) => [l.countries[0], l.path]));
  const noCity = places.jobs - places.city;
  return (
    <>
      <p>{number(places.city)} of our {number(places.jobs)} open jobs name a city. The other {number(noCity)} name only a country or region, or are open to people anywhere, so look for those by country or continent, or see the <Link href={filtersToHref({ anywhere: true })}>{number(places.anywhere)} jobs open worldwide</Link>.</p>
      <PlaceFinder placeholder="Find a country or city" groups={[
        { id: "countries", title: "By country", note: "Open jobs that name the country.", links: places.countries.map(countryLink) },
        { id: "cities", title: "By city", note: "Cities where at least five companies are hiring.", links: cityLinks(places.cities, places.countries) },
        { id: "continents", title: "By continent", note: "Open jobs in the continent’s countries.", links: places.continents.map((c) => ({ href: placeHref(c.id), name: c.name, count: c.jobs })) },
        {
          id: "remote", title: "Remote, by country", note: "Remote jobs that name the country they hire in.",
          links: places.countries.filter((c) => c.remote).sort((a, b) => b.remote - a.remote)
            .map((c) => ({ href: remotePages.get(c.code) ?? filtersToHref({ country: [c.code], workplace: ["remote"] }), name: c.name, count: c.remote })),
        },
      ]} />
    </>
  );
}
