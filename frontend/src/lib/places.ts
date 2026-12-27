import type { CategoryId, Workplace } from "./jobs";

/** Jobs by where they are, from the API's /api/places. */

export interface PlaceCount {
  jobs: number;
  /** Of the jobs, those done remotely. */
  remote: number;
  companies: number;
}
export interface CountryPlace extends PlaceCount {
  code: string;
  slug: string;
  name: string;
  /** The continent's id: null for a few uninhabited islands. */
  continent: string | null;
}
export interface CityCount extends PlaceCount {
  /** Its country's ISO code. */
  country: string;
  slug: string;
  name: string;
}

export interface Places {
  days: number;
  /** Every open job; those open to anyone anywhere; those naming no country; those naming a city. */
  jobs: number;
  anywhere: number;
  unstated: number;
  city: number;
  continents: (PlaceCount & { id: string; name: string })[];
  countries: CountryPlace[];
  cities: CityCount[];
}

/** What a country's and a city's page share. */
interface PlaceDetail extends PlaceCount {
  slug: string;
  name: string;
  days: number;
  /** Companies hiring there, most jobs first: the first 60. Premium: null without it. */
  hiring: { slug: string; name: string; logo: string | null; jobs: number }[] | null;
  categories: { id: CategoryId; label: string; count: number }[];
  workplaces: { id: Workplace; count: number }[];
}
export interface CountryDetail extends PlaceDetail {
  code: string;
  continent: string | null;
  /** Jobs that name the country but none of its cities. */
  withoutCity: number;
  cities: CityCount[];
}
export interface CityDetail extends PlaceDetail {
  country: { code: string; slug: string; name: string };
  others: CityCount[];
}

export const placeHref = (place: string, city?: string) => `/places/${place}${city ? `/${city}` : ""}`;

/** Countries with too few companies are listed, but their thin pages are kept out of search engines. */
export const MIN_COMPANIES = 5;
export const countryPages = (places: Places) => places.countries.filter((c) => c.companies >= MIN_COMPANIES);
