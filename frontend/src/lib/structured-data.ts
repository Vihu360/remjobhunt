import { absolute, SITE_DESCRIPTION, SITE_NAME } from "./site";
import type { JobDetail } from "./jobs";
import type { Post } from "./posts";

/** schema.org data: https://schema.org and Google's guides at https://developers.google.com/search/docs/appearance/structured-data */

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

const REGION_NAMES: Record<string, string> = {
  europe: "Europe", emea: "Europe, Middle East and Africa", "north-america": "North America", "latin-america": "Latin America",
  americas: "The Americas", apac: "Asia-Pacific", asia: "Asia", "middle-east": "Middle East", africa: "Africa", oceania: "Oceania",
};

export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": absolute("/#organization"),
    name: SITE_NAME,
    url: absolute("/"),
    logo: absolute("/icon.svg"),
    description: SITE_DESCRIPTION,
  };
}

export function websiteLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": absolute("/#website"),
    name: SITE_NAME,
    url: absolute("/"),
    description: SITE_DESCRIPTION,
    publisher: { "@id": absolute("/#organization") },
    inLanguage: "en",
  };
}

/** The trail of pages above this one: [name, path] from the home page down. */
export function breadcrumbLd(trail: [name: string, path: string][]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absolute(path) })),
  };
}

/** A blog post, with who wrote it and when. */
export function blogPostingLd(post: Post, path: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.published,
    dateModified: post.updated,
    author: { "@type": "Person", name: post.author, url: absolute("/about") },
    publisher: { "@id": absolute("/#organization") },
    mainEntityOfPage: absolute(path),
    image: absolute("/images/alpine-lake.webp"),
    inLanguage: "en",
  };
}

/** Questions and answers shown on the page. The answers must be the same text people see. */
export function faqLd(faq: { question: string; answer: string }[], language = "en") {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: language,
    mainEntity: faq.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

const EMPLOYMENT: [RegExp, string][] = [
  [/intern/i, "INTERN"],
  [/part[\s-]?time/i, "PART_TIME"],
  [/contract|freelance|consult/i, "CONTRACTOR"],
  [/temp|seasonal|fixed[\s-]?term/i, "TEMPORARY"],
  [/full[\s-]?time|permanent|regular/i, "FULL_TIME"],
];

const UNIT = { year: "YEAR", month: "MONTH", hour: "HOUR" } as const;

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A job for Google for Jobs and other job search engines.
 * The description is what the page shows the visitor: structured data must match the visible page.
 */
export function jobPostingLd(job: JobDetail) {
  const description = job.fullDescription ?? job.description;
  const employment = job.internship ? "INTERN" : EMPLOYMENT.find(([pattern]) => job.type && pattern.test(job.type))?.[1];
  const remote = job.workplace === "remote";
  const places = [
    ...job.countries.map((code) => ({ "@type": "Country", name: countryNames.of(code) ?? code })),
    ...job.regions.map((id) => ({ "@type": "AdministrativeArea", name: REGION_NAMES[id] ?? id })),
  ];
  // An office address: each city named, in the job's one country, or the countries alone.
  const offices = job.countries.length === 1 && job.cities.length
    ? job.cities.map((city) => ({ "@type": "Place", address: { "@type": "PostalAddress", addressLocality: city, addressCountry: job.countries[0] } }))
    : job.countries.map((code) => ({ "@type": "Place", address: { "@type": "PostalAddress", addressCountry: code } }));

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: description.map((line) => `<p>${escapeHtml(line)}</p>`).join(""),
    datePosted: job.postedAt,
    identifier: { "@type": "PropertyValue", name: job.company, value: job.id },
    url: absolute(`/jobs/${encodeURIComponent(job.id)}`),
    hiringOrganization: {
      "@type": "Organization",
      name: job.company,
      ...(job.companyLogo && { logo: job.companyLogo }),
    },
    ...(employment && { employmentType: employment }),
    // Remote: where the person may live. Open worldwide: no limit to state.
    ...(remote && { jobLocationType: "TELECOMMUTE" }),
    ...(remote && !job.anywhere && places.length && { applicantLocationRequirements: places }),
    ...(!remote && offices.length && { jobLocation: offices }),
    ...(job.salary && {
      baseSalary: {
        "@type": "MonetaryAmount",
        currency: job.salary.currency,
        value: { "@type": "QuantitativeValue", minValue: job.salary.min, maxValue: job.salary.max, unitText: UNIT[job.salary.period] },
      },
    }),
    ...(job.experienceYears !== null && {
      experienceRequirements: job.experienceYears === 0
        ? "no requirements"
        : { "@type": "OccupationalExperienceRequirements", monthsOfExperience: job.experienceYears * 12 },
    }),
    // Applying happens on the company's careers page, not here.
    directApply: false,
  };
}
