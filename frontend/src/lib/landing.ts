import type { JobFilters } from "./jobs";
import { PLACE_LINKS, ROLE_LINKS } from "./landing-links";
import { ROLE_LANDINGS } from "./landing-roles";
import { SITE_NAME } from "./site";

/**
 * Pages of remote jobs for one market or type of work, written for the searches people make there
 * ("remote jobs singapore", "emploi télétravail"). Each lists remote jobs that hire there or worldwide.
 */
export interface Landing {
  /** Address on the site. Pages under /remote-jobs/ use the last part as their slug. */
  path: string;
  /** The place in a sentence: "Singapore", "the United States". */
  place: string;
  /** Its name in a list of links. */
  label: string;
  lang: "en" | "fr";
  /** ISO codes of the countries it covers; none for jobs open worldwide only. */
  countries: string[];
  /** For a page about one type of work, in any place: which, and its name in a sentence ("software engineering"). */
  category?: JobFilters["category"];
  /** For a page about anything else the job list can be narrowed to, in any place. `work` names it in a sentence ("entry-level"). */
  narrowed?: Partial<Pick<JobFilters, "experience" | "kind" | "topic">>;
  /** For a page about one city: "US-new-york". It lists remote jobs that name the city, not worldwide ones. */
  city?: string;
  work?: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  /** The same page in another language: hreflang, and a link in the intro. */
  translation?: { lang: "en" | "fr"; path: string; label: string };
  /** Questions about this place, after the ones every page has. */
  faq: { question: string; answer: string }[];
}

const EUROPE = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE", "GB", "CH", "NO", "IS",
];
const APAC = ["SG", "JP", "KR", "HK", "TW", "MY", "TH", "VN", "PH", "ID", "AU", "NZ"];

const EU_PAY = {
  question: "Will remote jobs here show the salary?",
  answer: "More of them will. The EU Pay Transparency Directive, which EU countries had to bring into national law by June 2026, gives candidates the right to know the starting pay or its range before the interview. On this page, the range is shown on each job whenever the company publishes it.",
};

export const LANDINGS: Landing[] = [
  {
    path: "/remote-jobs/united-states",
    place: "the United States",
    label: "United States",
    lang: "en",
    countries: ["US"],
    title: `Remote Jobs in the USA, Hiring Now · ${SITE_NAME}`,
    description: "Remote jobs open to people in the United States, straight from company careers pages, with pay ranges whenever the company publishes them. Updated every hour.",
    h1: "Remote jobs in the United States",
    intro: "Remote jobs open to people living in the United States, from startups and established companies that post on their own careers pages. Pay is shown whenever the company publishes a range, and you can sort by it.",
    faq: [
      {
        question: "Do remote jobs in the US show salaries?",
        answer: "Many do. Colorado, California, Washington, New York and several other states require pay ranges in job posts, so companies that hire across the US often publish one for every listing. The range appears on each job when the company shares it, and you can sort the list by highest pay.",
      },
      {
        question: "Are there entry-level remote jobs in the US?",
        answer: "Yes. On the job board, choose Entry level (0–1 years) under experience, or switch to Internships. Entry-level remote roles are fewer and fill quickly, so apply soon after a job is posted.",
      },
    ],
  },
  {
    path: "/remote-jobs/new-york",
    place: "New York",
    label: "New York",
    lang: "en",
    countries: [],
    city: "US-new-york",
    title: `Remote Jobs in New York (NYC), Hiring Now · ${SITE_NAME}`,
    description: "Remote jobs at companies hiring in New York, straight from their own careers pages, with pay ranges whenever they’re published. Updated every hour.",
    h1: "Remote jobs in New York",
    intro: "Remote jobs whose listing names New York as a place they hire. Many are at companies with an office in the city, so check the description if you’d rather never go in.",
    faq: [
      {
        question: "Do remote jobs in New York have to show the salary?",
        answer: "Often, yes. New York State requires employers with four or more employees to give a pay range in job ads, and that includes remote jobs that report to a supervisor or office in the state. The range appears on each job here when the company publishes it.",
      },
      {
        question: "Can I apply if I live outside New York?",
        answer: "Sometimes. A listing that names New York may also name other cities or states, and each job here shows every place it hires. For more choice, see the page for remote jobs in the whole United States.",
      },
    ],
  },
  {
    path: "/remote-jobs/canada",
    place: "Canada",
    label: "Canada",
    lang: "en",
    countries: ["CA"],
    title: `Remote Jobs in Canada, Hiring Now · ${SITE_NAME}`,
    description: "Remote jobs open to people in Canada: roles hiring in Canada, across North America or worldwide, from company careers pages. Updated every hour.",
    h1: "Remote jobs in Canada",
    intro: "Remote jobs you can do from Canada, whether the company hires there, across North America or worldwide. Some are limited to certain provinces, which the description says.",
    faq: [
      {
        question: "Can I work remotely from Canada for a US company?",
        answer: "Yes, when the listing hires in Canada, North America or worldwide. The company may employ you through a Canadian entity or an employer of record, or take you on as a contractor. Ask which before you accept, as it changes your taxes and benefits. A listing that names only the United States usually can’t hire you in Canada.",
      },
      {
        question: "Do remote jobs in Canada show the salary?",
        answer: "More of them do. British Columbia and Ontario both have pay transparency laws that cover many public job ads. Check the currency: US companies often publish their range in US dollars.",
      },
    ],
  },
  {
    path: "/remote-jobs/united-kingdom",
    place: "the United Kingdom",
    label: "United Kingdom",
    lang: "en",
    countries: ["GB"],
    title: `Remote Jobs in the UK: Work From Home Roles · ${SITE_NAME}`,
    description: "Remote and work from home jobs open to people in the UK: roles that hire in the UK, across Europe or worldwide, from company careers pages. Updated every hour.",
    h1: "Remote jobs in the United Kingdom",
    intro: "Remote and work from home jobs open to people in the UK: roles that hire in the UK, across Europe or EMEA, or anywhere. Every listing comes from the hiring company’s own careers page.",
    faq: [
      {
        question: "Can I work for a US company from the UK?",
        answer: "Yes, when the job hires in the UK, Europe, EMEA or worldwide, which is what this page lists. UK hours overlap with the US East Coast in the afternoon: 2pm in London is 9am in New York for most of the year.",
      },
    ],
  },
  {
    path: "/remote-jobs/singapore",
    place: "Singapore",
    label: "Singapore",
    lang: "en",
    countries: ["SG"],
    title: `Remote & Work From Home Jobs in Singapore · ${SITE_NAME}`,
    description: "Remote and work from home jobs you can do from Singapore: roles hiring in Singapore, Asia-Pacific or worldwide, from company careers pages. Updated every hour.",
    h1: "Remote and work from home jobs in Singapore",
    intro: "Remote jobs you can do from Singapore: roles that hire in Singapore, across Asia-Pacific, or anywhere in the world. Every listing comes from the hiring company’s own careers page and is checked every hour, so closed roles drop off on their own.",
    faq: [
      {
        question: "Can I work for a US or European company from Singapore?",
        answer: "Yes, if the job hires in Singapore, in Asia-Pacific or worldwide, which is what this page lists. Time zones matter as much as location: Singapore (UTC+8) shares its afternoon with Europe’s morning, so 3pm to 6pm in Singapore is 8am to 11am in Paris or Berlin in winter. Overlap with US teams is small, so US roles that hire in Asia usually expect asynchronous work.",
      },
      {
        question: "What is the difference between remote, hybrid and work from home jobs?",
        answer: "Here, remote and work from home mean the same thing: you can work from home full time. Hybrid jobs ask for some days at an office, so they are not on this page; you can find them on the full job board.",
      },
    ],
  },
  {
    path: "/remote-jobs/france",
    place: "France",
    label: "France",
    lang: "en",
    countries: ["FR"],
    title: `Remote Jobs in France (Full Remote) · ${SITE_NAME}`,
    description: "Full remote jobs open to people in France, from companies hiring in France, across Europe or worldwide. Straight from company careers pages, updated every hour.",
    h1: "Remote jobs in France",
    intro: "Remote jobs open to people living in France, from French and international companies that hire in France, across Europe, or anywhere.",
    translation: { lang: "fr", path: "/fr/emploi-teletravail", label: "Voir cette page en français" },
    faq: [EU_PAY],
  },
  {
    path: "/remote-jobs/germany",
    place: "Germany",
    label: "Germany",
    lang: "en",
    countries: ["DE"],
    title: `Remote Jobs in Germany: Home Office & Remote Roles · ${SITE_NAME}`,
    description: "Remote and home office jobs open to people in Germany, from Berlin startups to companies hiring across Europe. Mostly in English, updated every hour.",
    h1: "Remote jobs in Germany",
    intro: "Remote and home office jobs open to people in Germany, from Berlin startups to international companies hiring across Europe. Most listings are in English.",
    faq: [
      {
        question: "Do I need to speak German for these remote jobs?",
        answer: "Not for most of them. Companies that hire across Europe usually work in English, and the job description says when German is needed.",
      },
      EU_PAY,
    ],
  },
  {
    path: "/remote-jobs/netherlands",
    place: "the Netherlands",
    label: "Netherlands",
    lang: "en",
    countries: ["NL"],
    title: `Remote Jobs in the Netherlands · ${SITE_NAME}`,
    description: "Remote jobs open to people in the Netherlands, from Amsterdam startups and companies hiring across Europe or worldwide. Updated every hour.",
    h1: "Remote jobs in the Netherlands",
    intro: "Remote jobs open to people in the Netherlands, from Amsterdam startups and companies hiring across Europe or worldwide. Most listings are in English.",
    faq: [
      {
        question: "Do I need to speak Dutch for these remote jobs?",
        answer: "Not for most of them. Companies that hire across Europe usually work in English, and the job description says when Dutch is needed.",
      },
      EU_PAY,
    ],
  },
  {
    path: "/remote-jobs/europe",
    place: "Europe",
    label: "Europe",
    lang: "en",
    countries: EUROPE,
    title: `Remote Jobs in Europe: Open to EU & UK Residents · ${SITE_NAME}`,
    description: "Remote jobs open to people living in Europe: the EU, the UK, Switzerland and Norway. Jobs hiring across Europe, EMEA or worldwide, updated every hour.",
    h1: "Remote jobs in Europe",
    intro: "Remote jobs open to people living in Europe: the EU, the UK, Switzerland and Norway. Includes jobs that hire in one European country, across Europe or EMEA, and anywhere in the world.",
    faq: [
      {
        question: "Can I apply from any European country?",
        answer: "Only where the company hires. Some jobs hire anywhere in Europe; others name a few countries because the company can only employ people where it has a legal entity or an employer of record. Each job lists where it hires, and the country filter shows only the jobs open to your country.",
      },
      EU_PAY,
    ],
  },
  {
    path: "/remote-jobs/india",
    place: "India",
    label: "India",
    lang: "en",
    countries: ["IN"],
    title: `Remote Jobs in India: Work From Home Roles · ${SITE_NAME}`,
    description: "Remote and work from home jobs open to people in India: roles hiring in India, across Asia-Pacific or worldwide, from company careers pages. Updated every hour.",
    h1: "Remote jobs in India",
    intro: "Remote and work from home jobs you can do from India, at Indian companies and at companies abroad that hire there or worldwide.",
    faq: [
      {
        question: "Can I work from India for a company abroad?",
        answer: "Yes, when the listing hires in India, Asia-Pacific or worldwide. The company may employ you through an Indian entity or an employer of record, or take you on as a contractor who handles their own tax. Ask which before you accept.",
      },
      {
        question: "Will I have to work US or UK hours from India?",
        answer: "It depends on the team. UK and European hours overlap with the Indian afternoon and evening, while US teams often ask for a few hours late in the evening. The description usually gives the hours, and it’s worth asking about them in the first interview.",
      },
    ],
  },
  {
    path: "/remote-jobs/asia-pacific",
    place: "Asia-Pacific",
    label: "Asia-Pacific",
    lang: "en",
    countries: APAC,
    title: `Remote Jobs in Asia-Pacific (APAC) · ${SITE_NAME}`,
    description: "Remote jobs open to people in Asia-Pacific: Singapore, Japan, Australia, the Philippines and more, plus jobs open worldwide. Updated every hour.",
    h1: "Remote jobs in Asia-Pacific",
    intro: "Remote jobs open to people in Asia-Pacific, including Singapore, Japan, Australia, the Philippines and Malaysia, plus jobs that hire anywhere.",
    faq: [
      {
        question: "Which time zones do remote jobs in Asia-Pacific work in?",
        answer: "Most roles that hire in the region keep hours between UTC+7 and UTC+10, from Bangkok to Sydney. European and US companies that hire in Asia often ask for a few hours of overlap: your late afternoon for Europe, or your early morning for the US West Coast.",
      },
    ],
  },
  {
    path: "/remote-jobs/anywhere",
    place: "anywhere in the world",
    label: "Anywhere",
    lang: "en",
    countries: [],
    title: `Remote Jobs You Can Do From Anywhere in the World · ${SITE_NAME}`,
    description: "Remote jobs with no country limit: companies that hire wherever you live. Straight from company careers pages, updated every hour.",
    h1: "Remote jobs open worldwide",
    intro: "Jobs with no country limit: the company hires wherever you live. These are the most flexible remote jobs and the most competitive, so apply early.",
    faq: [
      {
        question: "Are “work from anywhere” jobs really open to every country?",
        answer: "These listings name no country or region, so the company says it hires worldwide. A few countries can still be excluded for legal reasons, such as sanctions, and some companies hire people abroad as contractors rather than employees. The job description has the details.",
      },
    ],
  },
  {
    path: "/fr/emploi-teletravail",
    place: "France",
    label: "Télétravail en France",
    lang: "fr",
    countries: ["FR"],
    title: `Emploi en télétravail : offres full remote en France · ${SITE_NAME}`,
    description: "Offres d’emploi en télétravail ouvertes aux personnes qui vivent en France : postes full remote en France, en Europe ou dans le monde. Mises à jour toutes les heures.",
    h1: "Offres d’emploi en télétravail (full remote) en France",
    intro: "Des emplois en télétravail ouverts aux personnes qui vivent en France : des postes qui recrutent en France, partout en Europe ou dans le monde entier. Chaque offre vient de la page carrières de l’entreprise. La plupart sont rédigées en anglais.",
    translation: { lang: "en", path: "/remote-jobs/france", label: "View this page in English" },
    faq: [
      {
        question: "Peut-on travailler en télétravail depuis la France pour une entreprise étrangère ?",
        answer: "Oui, lorsque l’offre recrute en France, en Europe, dans la zone EMEA ou dans le monde entier : c’est ce que liste cette page. Selon l’entreprise, vous serez salarié d’une entité française, salarié via un « employer of record » (EOR), ou indépendant. Demandez-le avant d’accepter une offre, car cela change votre protection sociale et vos impôts.",
      },
      {
        question: "Les offres en télétravail affichent-elles le salaire ?",
        answer: "De plus en plus. La directive européenne sur la transparence des rémunérations, que les pays de l’UE devaient transposer avant juin 2026, donne aux candidats le droit de connaître le salaire de départ ou sa fourchette avant l’entretien. Ici, la fourchette apparaît sur chaque offre dès que l’entreprise la publie.",
      },
      {
        question: "Faut-il parler anglais pour ces emplois en télétravail ?",
        answer: "Pour la plupart, oui : les entreprises qui recrutent dans plusieurs pays travaillent souvent en anglais. La description du poste précise les langues demandées.",
      },
    ],
  },
];

/** Every page here: places, then types of work. */
export const ALL_LANDINGS = [...LANDINGS, ...ROLE_LANDINGS];

/** The pages under /remote-jobs/, by slug. */
export const REMOTE_JOBS = new Map(ALL_LANDINGS.filter((l) => l.path.startsWith("/remote-jobs/")).map((l) => [l.path.split("/").pop()!, l]));

// Stops the build when a page is added, renamed or removed in one list only.
const names = (links: { path: string; label: string }[]) => links.map((l) => `${l.path} ${l.label}`).join("\n");
if (names(LANDINGS) !== names(PLACE_LINKS) || names(ROLE_LANDINGS) !== names(ROLE_LINKS)) throw new Error("lib/landing-links.ts doesn’t list the same pages as lib/landing.ts and lib/landing-roles.ts.");
