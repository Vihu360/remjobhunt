import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { JobsSection } from "@/components/jobs-section";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { JobBoardSkeleton } from "@/components/skeleton";
import { getJson } from "@/lib/api";
import { filtersToParams, jobsApiPath, NO_FILTERS, type CategoryId, type JobResults } from "@/lib/jobs";
import { LANDINGS, type Landing } from "@/lib/landing";
import { OPEN_GRAPH, SITE_NAME } from "@/lib/site";
import { breadcrumbLd, faqLd } from "@/lib/structured-data";
import boardStyles from "@/app/page.module.css";
import styles from "./landing-page.module.css";

/** The filters a market's page lists: remote jobs aimed at its countries, plus those open worldwide. */
const filtersOf = ({ countries }: Landing) => ({ ...NO_FILTERS, country: countries, anywhere: true, workplace: ["remote" as const] });

export function landingMetadata(landing: Landing): Metadata {
  const languages = landing.translation
    ? { [landing.lang]: landing.path, [landing.translation.lang]: landing.translation.path, "x-default": landing.lang === "en" ? landing.path : landing.translation.path }
    : undefined;
  return {
    title: landing.title,
    description: landing.description,
    alternates: { canonical: landing.path, ...(languages && { languages }) },
    openGraph: { ...OPEN_GRAPH, title: landing.title, description: landing.description, url: landing.path, locale: landing.lang === "fr" ? "fr_FR" : "en_US" },
  };
}

const TEXT = {
  en: { home: "Home", jobs: "Jobs", more: "Remote jobs in other places", faq: (place: string) => `Questions about remote jobs in ${place}` },
  fr: { home: "Accueil", jobs: "Offres", more: "Télétravail dans d’autres pays (en anglais)", faq: () => "Questions sur le télétravail en France" },
};

export function LandingPage({ landing }: { landing: Landing }) {
  const text = TEXT[landing.lang];
  const place = landing.countries.length ? landing.place : "worldwide";
  return (
    <>
      <SiteHeader />
      <main className={boardStyles.jobBoard} lang={landing.lang}>
        <nav aria-label="Breadcrumb" className={styles.crumbs}>
          <Link href="/">{text.home}</Link> <span aria-hidden>›</span> <Link href="/jobs">{text.jobs}</Link> <span aria-hidden>›</span> <span aria-current="page">{landing.label}</span>
        </nav>
        <h1 className={boardStyles.boardTitle}>{landing.h1}</h1>
        <p className={styles.intro}>
          {landing.intro}
          {landing.translation && <> <Link href={landing.translation.path} hrefLang={landing.translation.lang} lang={landing.translation.lang}>{landing.translation.label}</Link></>}
        </p>
        {/* The job board itself is in English. */}
        <div lang="en">
          <Suspense fallback={<JobBoardSkeleton />}>
            <JobsSection searchParams={Promise.resolve(Object.fromEntries(filtersToParams(filtersOf(landing))))} />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <Questions landing={landing} heading={text.faq(place)} />
        </Suspense>
        <nav aria-label={text.more} className={styles.places}>
          <h2>{text.more}</h2>
          <ul>
            {LANDINGS.filter((l) => l !== landing && l.lang === "en").map((l) => (
              <li key={l.path}><Link href={l.path} lang="en">{l.label}</Link></li>
            ))}
          </ul>
        </nav>
        <JsonLd data={breadcrumbLd([[text.home, "/"], [text.jobs, "/jobs"], [landing.label, landing.path]])} />
      </main>
      <SiteFooter />
    </>
  );
}

const CATEGORY_FR: Partial<Record<CategoryId, string>> = {
  engineering: "le développement logiciel", data: "la data et l’IA", design: "le design", product: "le produit", marketing: "le marketing",
  sales: "la vente", support: "le support client", operations: "les opérations", finance: "la finance et le juridique", people: "les RH et le recrutement",
};

/** Questions people ask about remote work in this place, with today's numbers. Shown on the page and given as FAQPage data. */
async function Questions({ landing, heading }: { landing: Landing; heading: string }) {
  const results = await getJson<JobResults>(jobsApiPath(filtersOf(landing), undefined, 1));
  const top = (results?.categories ?? []).filter((c) => c.count > 0 && c.id !== "other").sort((a, b) => b.count - a.count).slice(0, 3);
  const faq = [...(results ? [count(landing, results.matching, top.map((c) => c.id), top.map((c) => c.label))] : []), legit(landing), ...landing.faq];
  return (
    <section className={styles.faq} aria-labelledby="faq">
      <h2 id="faq">{heading}</h2>
      <dl>
        {faq.map(({ question, answer }) => (
          <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>
        ))}
      </dl>
      <JsonLd data={faqLd(faq, landing.lang)} />
    </section>
  );
}

const list = (items: string[], and: string) => items.length > 1 ? `${items.slice(0, -1).join(", ")} ${and} ${items.at(-1)}` : items[0] ?? "";

function count(landing: Landing, matching: number, ids: CategoryId[], labels: string[]) {
  if (landing.lang === "fr") {
    const kinds = list(ids.map((id) => CATEGORY_FR[id]).filter((k): k is string => Boolean(k)), "et");
    return {
      question: "Combien d’offres en télétravail sont ouvertes en France ?",
      answer: `En ce moment, ${matching.toLocaleString("fr-FR")} offres en télétravail sur ${SITE_NAME} sont ouvertes aux personnes qui vivent en France, y compris les postes ouverts dans le monde entier.${kinds ? ` Les plus nombreuses concernent ${kinds}.` : ""} La liste est mise à jour toutes les heures depuis les pages carrières des entreprises, et une offre disparaît dès que l’entreprise la ferme.`,
    };
  }
  const kinds = list(labels.map((l) => l.toLowerCase().replace(/\bai\b/, "AI")), "and");
  const worldwide = landing.countries.length === 0;
  return {
    question: worldwide ? "How many remote jobs are open worldwide right now?" : `How many remote jobs are open to people in ${landing.place}?`,
    answer: `Right now ${matching.toLocaleString("en")} remote jobs on ${SITE_NAME} are open to people ${worldwide ? "anywhere in the world" : `in ${landing.place}, counting jobs open worldwide`}.${kinds ? ` The most common are in ${kinds}.` : ""} The list is refreshed every hour from companies’ own careers pages, and a job leaves it when the company closes it.`,
  };
}

function legit(landing: Landing) {
  return landing.lang === "fr"
    ? {
        question: "Ces offres en télétravail sont-elles fiables ?",
        answer: "Chaque offre vient de la page carrières de l’entreprise qui recrute, sur des outils comme Greenhouse, Lever, Ashby ou Workday, et vous postulez sur le site de l’entreprise. Méfiez-vous de toute « offre » qui demande de payer des frais, d’acheter du matériel à l’avance ou de passer sur une messagerie avant un entretien : un vrai employeur ne le fait pas.",
      }
    : {
        question: "Are these remote jobs legit?",
        answer: "Every listing comes from the hiring company’s own careers page, on systems such as Greenhouse, Lever, Ashby and Workday, and you apply on the company’s site. Be careful with any “job” that asks you to pay a fee, buy equipment up front, or move to a messaging app before an interview: real employers don’t.",
      };
}
