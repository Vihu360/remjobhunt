import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { aroundJobs, FixedJobs } from "@/components/jobs-section";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Bone, JobBoardSkeleton } from "@/components/skeleton";
import { getCounts, getNumbers } from "@/lib/cached";
import { jobsApiPath, NO_FILTERS, type CategoryId, type JobFilters } from "@/lib/jobs";
import { insightPath, number, paySentence, type PageInsight } from "@/lib/insights";
import { LANDINGS, type Landing } from "@/lib/landing";
import { ROLE_LANDINGS } from "@/lib/landing-roles";
import { OPEN_GRAPH, SITE_NAME } from "@/lib/site";
import { breadcrumbLd, faqLd } from "@/lib/structured-data";
import boardStyles from "@/app/page.module.css";
import styles from "./landing-page.module.css";

/** The filters a page lists: one kind of work anywhere, one city, or remote jobs aimed at a market's countries plus those open worldwide. */
const filtersOf = ({ countries, category, narrowed, city, work }: Landing): JobFilters => ({ ...NO_FILTERS, category: category ?? ("" as const), country: countries, anywhere: !work && !city, city: city ?? "", workplace: ["remote" as const], ...narrowed });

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
  en: { home: "Home", jobs: "Jobs", more: "Remote jobs in other places", roles: "Remote jobs by type of work", faq: ({ work, countries, place, city }: Landing) => `Questions about remote ${work ? `${work} jobs` : countries.length || city ? `jobs in ${place}` : "jobs worldwide"}` },
  fr: { home: "Accueil", jobs: "Offres", more: "Télétravail dans d’autres pays (en anglais)", roles: "Télétravail par métier (en anglais)", faq: () => "Questions sur le télétravail en France" },
};

export function LandingPage({ landing }: { landing: Landing }) {
  const text = TEXT[landing.lang];
  const around = aroundJobs();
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
        <Suspense fallback={<div className={styles.answer} aria-hidden><Bone width="96%" style={{ marginTop: 8 }} /><Bone width="88%" style={{ marginTop: 16 }} /><Bone width="52%" style={{ marginTop: 16 }} /></div>}>
          <Answer landing={landing} />
        </Suspense>
        {/* The job board itself is in English. */}
        <div lang="en">
          <Suspense fallback={<JobBoardSkeleton />}>
            <FixedJobs filters={filtersOf(landing)} around={around} />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <Questions landing={landing} heading={text.faq(landing)} />
        </Suspense>
        <nav aria-label={text.more} className={styles.places}>
          <h2>{text.more}</h2>
          <ul>
            {LANDINGS.filter((l) => l !== landing && l.lang === "en").map((l) => (
              <li key={l.path}><Link href={l.path} lang="en">{l.label}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label={text.roles} className={styles.places}>
          <h2>{text.roles}</h2>
          <ul>
            {ROLE_LANDINGS.filter((l) => l !== landing).map((l) => (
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

/** The page's question answered in a few sentences with today's numbers, above the jobs: what answer engines quote. */
async function Answer({ landing }: { landing: Landing }) {
  const now = await getNumbers<PageInsight>(insightPath(filtersOf(landing)));
  if (!now?.jobs) return null;
  if (landing.lang === "fr") {
    const n = (value: number) => value.toLocaleString("fr-FR");
    return <p className={styles.answer}>{SITE_NAME} recense en ce moment <strong>{n(now.jobs)} offres en télétravail</strong> ouvertes aux personnes qui vivent en France, dans {n(now.companies)} entreprises. {n(now.anywhere)} recrutent dans le monde entier et {n(now.paid)} affichent un salaire. Toutes ont été publiées au cours des {now.days} derniers jours.</p>;
  }
  const { work, countries, place, city } = landing;
  return (
    <p className={styles.answer}>
      {SITE_NAME} lists <strong>{number(now.jobs)} remote {work ? `${work} ` : ""}jobs</strong> at {number(now.companies)} companies right now, all posted in the last {now.days} days
      {work ? <>, and {number(now.anywhere)} of them hire anywhere in the world.</> : city ? <>. Each one names {place} as a place it hires.</> : countries.length
        ? <>. All are open to people in {place}, including {number(now.anywhere)} that hire anywhere in the world.</>
        : <>, with no limit on where you live.</>}
      {" "}{number(now.paid)} publish their pay. {now.pay && paySentence(now.pay)}
    </p>
  );
}

/** Questions people ask about remote work in this place, with today's numbers. Shown on the page and given as FAQPage data. */
async function Questions({ landing, heading }: { landing: Landing; heading: string }) {
  if (landing.work) {
    const now = await getNumbers<PageInsight>(insightPath(filtersOf(landing)));
    return <Faq faq={[...pay(landing.work, now), ...landing.faq, legit(landing)]} heading={heading} lang={landing.lang} />;
  }
  const results = await getCounts(jobsApiPath(filtersOf(landing), 1));
  const top = (results?.categories ?? []).filter((c) => c.count > 0 && c.id !== "other").sort((a, b) => b.count - a.count).slice(0, 3);
  const faq = [...(results ? [count(landing, results.matching, top.map((c) => c.id), top.map((c) => c.label))] : []), legit(landing), ...landing.faq];
  return <Faq faq={faq} heading={heading} lang={landing.lang} />;
}

/** "How much do remote sales jobs pay?", when enough of them say. */
const pay = (work: string, now: PageInsight | null) => now?.pay
  ? [{ question: `How much do remote ${work} jobs pay?`, answer: `${paySentence(now.pay)} These are ranges companies publish in job posts for remote ${work} roles, so most are aimed at people in the United States. Pay in other countries is often lower.` }]
  : [];

function Faq({ faq, heading, lang }: { faq: { question: string; answer: string }[]; heading: string; lang: "en" | "fr" }) {
  return (
    <section className={styles.faq} aria-labelledby="faq">
      <h2 id="faq">{heading}</h2>
      <dl>
        {faq.map(({ question, answer }) => (
          <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>
        ))}
      </dl>
      <JsonLd data={faqLd(faq, lang)} />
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
  const worldwide = landing.countries.length === 0 && !landing.city;
  return {
    question: worldwide ? "How many remote jobs are open worldwide right now?" : landing.city ? `How many remote jobs are there in ${landing.place}?` : `How many remote jobs are open to people in ${landing.place}?`,
    answer: `Right now ${matching.toLocaleString("en")} remote jobs on ${SITE_NAME} ${landing.city ? `name ${landing.place} as a place they hire` : `are open to people ${worldwide ? "anywhere in the world" : `in ${landing.place}, counting jobs open worldwide`}`}.${kinds ? ` The most common are in ${kinds}.` : ""} The list is refreshed every hour from companies’ own careers pages, and a job leaves it when the company closes it.`,
  };
}

function legit(landing: Landing) {
  return landing.lang === "fr"
    ? {
        question: "Ces offres en télétravail sont-elles fiables ?",
        answer: "Chaque offre vient de la page carrières de l’entreprise qui recrute, et vous postulez sur le site de l’entreprise. Méfiez-vous de toute « offre » qui demande de payer des frais, d’acheter du matériel à l’avance ou de passer sur une messagerie avant un entretien : un vrai employeur ne le fait pas.",
      }
    : {
        question: "Are these remote jobs legit?",
        answer: "Every listing comes from the hiring company’s own careers page, and you apply on the company’s site. Be careful with any “job” that asks you to pay a fee, buy equipment up front, or move to a messaging app before an interview: real employers don’t.",
      };
}
