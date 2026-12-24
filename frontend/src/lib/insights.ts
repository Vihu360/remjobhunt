import { filtersToParams, type CategoryId } from "./jobs";

/** Numbers about the remote jobs open now, from the API's /api/insights. */

/** Yearly pay: half of the jobs are between `low` and `high`. */
export interface Pay {
  currency: string;
  low: number;
  median: number;
  high: number;
  /** Jobs it was worked out from. */
  jobs: number;
}

export interface Insight {
  jobs: number;
  companies: number;
  /** Jobs open to people in any country. */
  anywhere: number;
  /** Jobs that publish pay, in any currency. */
  paid: number;
  /** Of the jobs paid in US dollars; null for too few. */
  pay: Pay | null;
}

export interface PageInsight extends Insight {
  /** Jobs posted within this many days are counted. */
  days: number;
}

export interface Report {
  at: string;
  days: number;
  minSample: number;
  all: Insight;
  roles: (Insight & { id: CategoryId; label: string })[];
  countries: { code: string; jobs: number; companies: number; paid: number; pay: Pay | null }[];
  experience: { entry: number; middle: number; senior: number; stated: number };
}

export const insightPath = (filters: { category?: CategoryId | ""; country?: string[]; anywhere?: boolean }) =>
  `/api/insights/summary?${filtersToParams({ category: filters.category, country: filters.country, anywhere: filters.anywhere })}`;

export const number = (n: number) => n.toLocaleString("en");

/** "$171,500", "€80,500", "CA$152,500" */
export const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);

/** "18%"; "under 1%" for a few. */
export function share(part: number, whole: number) {
  const percent = whole ? (part / whole) * 100 : 0;
  return percent > 0 && percent < 1 ? "under 1%" : `${Math.round(percent)}%`;
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
/** A country's name inside a sentence: "Germany", "the United States". */
export function countryInText(code: string) {
  const name = countryNames.of(code) ?? code;
  return /^(United |Netherlands$|Philippines$|Czech Republic$|Dominican Republic$|Bahamas$|Maldives$)/.test(name) ? `the ${name}` : name;
}

/** "engineering, sales and design" */
export const listed = (words: string[]) => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** "The median is $171,500 a year, and half of the jobs pay between … and …, based on 506 listings that publish pay in US dollars." */
export const paySentence = (pay: Pay) =>
  `The median is ${money(pay.median, pay.currency)} a year, and half of the jobs pay between ${money(pay.low, pay.currency)} and ${money(pay.high, pay.currency)}, based on ${number(pay.jobs)} listings that publish pay in US dollars.`;
