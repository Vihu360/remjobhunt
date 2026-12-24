import { ArrowLeft, ArrowRight, Bell, BriefcaseBusiness, ExternalLink, Globe, House, Lock, MapPin, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { Description } from "@/components/description";
import { JobList } from "@/components/job-board";
import { JsonLd } from "@/components/json-ld";
import { PremiumButton } from "@/components/premium";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { apiFetch } from "@/lib/api";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { blurb, type CompanyDetail } from "@/lib/companies";
import { filtersToHref, jobsApiPath, NO_FILTERS, WORKPLACES, type JobFilters, type JobResults } from "@/lib/jobs";
import { countryInText, listed as list } from "@/lib/insights";
import { SITE_NAME } from "@/lib/site";
import { breadcrumbLd } from "@/lib/structured-data";
import { CompanySkeleton } from "./company-skeleton";
import { tracked } from "@/lib/tracking";
import styles from "./page.module.css";

/** Null for a company we don't know; throws when the API can't be reached. */
const getCompany = cache(async (slug: string): Promise<CompanyDetail | null> => {
  const response = await apiFetch(`/api/companies/${encodeURIComponent(slug)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Companies API answered ${response.status}`);
  return response.json();
});

async function getJobs(filters: JobFilters): Promise<JobResults | null> {
  const response = await apiFetch(jobsApiPath(filters)).catch(() => null);
  return response?.ok ? response.json() : null;
}

export async function generateMetadata({ params }: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const company = await getCompany(decodeURIComponent((await params).slug)).catch(() => null);
  if (!company) return { title: `Company not found · ${SITE_NAME}`, robots: { index: false } };
  return {
    title: `${company.name}: ${company.jobs ? roles(company.jobs) : "no recent openings"} · ${SITE_NAME}`,
    description: company.description.length ? blurb(company.description.join("\n"), 155) : blurb(facts(company) ?? "", 155) || `Open roles at ${company.name}, from its own careers page.`,
    alternates: { canonical: `/companies/${encodeURIComponent(company.slug)}` },
    // A company with no open roles is a thin page: kept for visitors, left out of search.
    ...(!company.jobs && { robots: { index: false, follow: true } }),
  };
}

export default function CompanyPage({ params }: PageProps<"/companies/[slug]">) {
  return (
    <>
      <div className={styles.top}><SiteHeader /></div>
      <main className={styles.main}>
        <Link href="/companies" className={styles.back}><ArrowLeft size={18} aria-hidden /> All companies</Link>
        <Suspense fallback={<CompanySkeleton />}>
          <Company params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const money = (n: number) => `$${Math.round(n / 1000)}K`;
const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");
const roles = (n: number) => `${n.toLocaleString("en")} open ${n === 1 ? "role" : "roles"}`;
const kind = (label: string) => (label === "Other" ? "other" : label.toLowerCase().replace(/\bai\b/, "AI"));

/** The company's hiring in a few sentences, for a visitor or an answer engine. Null when it has no open roles. */
function facts(company: CompanyDetail) {
  const { name, jobs, anywhere, paid, usdPay, countries } = company;
  if (!jobs) return null;
  const remote = company.workplaces.find((w) => w.id === "remote")?.count ?? 0;
  const kinds = company.categories.filter((c) => c.id !== "other").slice(0, 3).map((c) => (c.id === "data" ? "data" : kind(c.label).replace(" & ", " and ")));
  const where = countries.slice(0, 3).map((c) => countryInText(c.code));
  return [
    `${name} has ${roles(jobs)} on ${SITE_NAME}${remote === 0 ? "" : remote === jobs ? (jobs === 1 ? ", and it’s remote" : ", all remote") : `, ${remote.toLocaleString("en")} of them remote`}.`,
    kinds.length ? `It’s hiring for ${list(kinds)} work${where.length ? `, mostly in ${list(where)}` : ""}.` : where.length ? `It’s hiring mostly in ${list(where)}.` : "",
    anywhere ? `${anywhere === jobs ? (jobs === 1 ? "The role is" : "All roles are") : `${anywhere.toLocaleString("en")} ${anywhere === 1 ? "role is" : "roles are"}`} open to people anywhere in the world.` : "",
    paid ? `Pay is published for ${paid === jobs ? (jobs === 1 ? "it" : "every role") : `${paid.toLocaleString("en")} of them`}${usdPay ? `, up to ${money(usdPay.max)} a year` : ""}.` : "",
  ].filter(Boolean).join(" ");
}

/** Text cut at the first sentence end past `at` characters: [start, rest]. Whole when there's none. */
function splitAfterSentences(text: string, at: number) {
  const end = text.slice(at).search(/[.!?]\s+(?=[A-Z“"(])/);
  return end < 0 ? [text] : [text.slice(0, at + end + 1), text.slice(at + end + 1).trim()];
}

/** The description's first paragraphs show; the rest opens on request. */
function About({ company }: { company: CompanyDetail }) {
  // One long paragraph splits after its first sentences, so it too can open on request.
  const lines = company.description.length === 1 && company.description[0].length > 480
    ? splitAfterSentences(company.description[0], 320)
    : company.description;
  if (!lines.length) {
    return <p className={styles.derived}>{company.name} hasn’t published a description we could find.</p>;
  }
  // Two paragraphs, or about 420 characters, before "Read more".
  let shown = 0, chars = 0;
  while (shown < lines.length && (shown < 1 || (shown < 2 && chars + lines[shown].length < 420))) chars += lines[shown++].length;
  const rest = lines.slice(shown);
  return (
    <div className={styles.description}>
      <Description lines={lines.slice(0, shown)} />
      {rest.length > 0 && (
        <details className={styles.readMore}>
          <summary><span>Read more</span><span>Show less</span></summary>
          <Description lines={rest} />
        </details>
      )}
    </div>
  );
}

async function Company({ params }: { params: PageProps<"/companies/[slug]">["params"] }) {
  const slug = decodeURIComponent((await params).slug);
  const company = await getCompany(slug);
  if (!company) notFound();

  const filters: JobFilters = { ...NO_FILTERS, company: company.slug };
  const jobs = company.jobs ? await getJobs(filters) : null;
  const top = company.categories[0]?.id ?? "other";
  const most = company.categories[0]?.count ?? 1;
  const remote = company.workplaces.find((w) => w.id === "remote")?.count ?? 0;

  return (
    <div className={styles.layout}>
      <section className={styles.summary} data-category={top} aria-labelledby="company-name">
        <div className={styles.identity}>
          <CompanyLogo name={company.name} src={company.logo} className={styles.mark} />
          <div>
            <h1 id="company-name">{company.name}</h1>
            {company.website && (
              <a href={company.website} target="_blank" rel="noopener noreferrer" className={styles.site}
                {...tracked("company_link_clicked", { company: company.name, kind: "website" })}>
                {host(company.website)} <ExternalLink size={14} aria-hidden />
              </a>
            )}
          </div>
        </div>
        <About company={company} />
        {company.jobs > 0 && <p className={styles.derived}>{facts(company)}</p>}
        <JsonLd data={breadcrumbLd([["Home", "/"], ["Companies", "/companies"], [company.name, `/companies/${encodeURIComponent(company.slug)}`]])} />
        <ul className={styles.chips} aria-label="Hiring at a glance">
          <li><BriefcaseBusiness size={18} aria-hidden /> {company.jobs ? roles(company.jobs) : "No recent openings"}</li>
          {remote > 0 && <li><House size={18} aria-hidden /> {remote === company.jobs ? "All remote" : `${remote.toLocaleString("en")} remote`}</li>}
          {company.anywhere > 0 && <li><Globe size={18} aria-hidden /> {company.anywhere.toLocaleString("en")} open worldwide</li>}
          {company.usdPay && <li><Wallet size={18} aria-hidden /> Up to {money(company.usdPay.max)} a year</li>}
        </ul>
      </section>

      <aside className={styles.aside} aria-label={`About hiring at ${company.name}`}>
        <section className={styles.hiring}>
          {company.jobs > 0 && <p className={styles.bigNumber}>{company.jobs.toLocaleString("en")}</p>}
          <h2>{company.jobs === 0 ? "No recent openings" : company.jobs === 1 ? "open role right now" : "open roles right now"}</h2>
          {company.jobs > 0
            ? <a href="#roles" className={`button ${styles.primary}`}>See {company.jobs === 1 ? "the role" : "all roles"} <ArrowRight size={18} aria-hidden /></a>
            : <Link href="/companies" className={`button ${styles.primary}`}>Find companies hiring now</Link>}
          {company.website && (
            <a href={company.website} target="_blank" rel="noopener noreferrer" className={`button ${styles.secondary}`}
              {...tracked("company_link_clicked", { company: company.name, kind: "website" })}>
              Visit {host(company.website)} <ExternalLink size={17} aria-hidden />
            </a>
          )}
          {company.careersUrl && (
            <a href={company.careersUrl} target="_blank" rel="noopener noreferrer" className={`button ${styles.secondary}`}
              {...tracked("company_link_clicked", { company: company.name, kind: "careers" })}>
              Open their careers page <ExternalLink size={17} aria-hidden />
            </a>
          )}
          {company.locked && (
            <PremiumButton className={`button ${styles.secondary}`} source="company_links">
              <Lock size={17} aria-hidden /> Unlock the company links
            </PremiumButton>
          )}
        </section>

        {company.categories.length > 0 && (
          <section className={styles.card}>
            <h2>Types of work</h2>
            <ul className={styles.bars}>
              {company.categories.slice(0, 6).map((c) => {
                const Icon = CATEGORY_ICONS[c.id];
                return (
                  <li key={c.id} data-category={c.id}>
                    <Link href={filtersToHref({ company: company.slug, category: c.id })}>
                      <span className={styles.barLabel}><Icon size={16} aria-hidden /> {c.label}<b>{c.count.toLocaleString("en")}</b></span>
                      <span className={styles.bar} aria-hidden="true"><i style={{ width: `${Math.max(6, (c.count / most) * 100)}%` }} /></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {company.categories.length > 6 && <p className={styles.note}>And {company.categories.length - 6} more types of work.</p>}
          </section>
        )}

        {(company.countries.length > 0 || company.workplaces.length > 0) && (
          <section className={styles.card}>
            <h2>Where they hire</h2>
            {company.workplaces.length > 0 && (
              <p className={styles.workplaces}>
                {company.workplaces.map((w) => <span key={w.id} data-workplace={w.id}>{WORKPLACES[w.id]} <b>{w.count.toLocaleString("en")}</b></span>)}
              </p>
            )}
            {company.countries.length > 0 && (
              <ul className={styles.places}>
                {company.countries.map((c) => (
                  <li key={c.code}><MapPin size={15} aria-hidden /> {countryNames.of(c.code) ?? c.code}<span>{c.count.toLocaleString("en")}</span></li>
                ))}
              </ul>
            )}
            {company.paid > 0 && <p className={styles.note}>Pay is published for {company.paid === company.jobs ? "every role" : `${company.paid.toLocaleString("en")} of ${company.jobs.toLocaleString("en")} roles`}.</p>}
          </section>
        )}

        <section className={`${styles.card} ${styles.nudge}`}>
          <h2>Hear about new roles</h2>
          <p>Get an email when companies like {company.name} post new jobs.</p>
          <Link href="/#alerts" className={styles.alert}><Bell size={17} aria-hidden /> Get job alerts</Link>
        </section>
      </aside>

      <section id="roles" className={styles.roles} aria-labelledby="roles-title">
        <div className={styles.rolesHead}>
          <h2 id="roles-title">Open roles at {company.name}</h2>
          {company.jobs > 0 && <Link href={filtersToHref({ company: company.slug })} className={styles.filterLink}>Filter these roles <ArrowRight size={16} aria-hidden /></Link>}
        </div>
        {company.jobs === 0 ? (
          <div className={styles.none}>
            <p>{company.name} has no recent openings. New roles show up here once we find them.</p>
          </div>
        ) : jobs ? (
          <JobList results={jobs} filters={filters} />
        ) : (
          <div className={styles.none}>
            <p>The roles didn’t load just now.</p>
            <a className="button" href={filtersToHref({ company: company.slug })}>See them on the job board</a>
          </div>
        )}
      </section>
    </div>
  );
}
