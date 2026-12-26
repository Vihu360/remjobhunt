import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { blurb, money, roles, toPublicCompany, type CompanyDetail } from "@/lib/companies";
import { jobsApiPath, NO_FILTERS, toList, type JobResults } from "@/lib/jobs";
import { countryInText, listed as list } from "@/lib/insights";
import { readPublic, readPublicOr } from "@/lib/public-api";
import { SITE_NAME } from "@/lib/site";
import { CompanyDetails } from "./company-details";
import { CompanySkeleton } from "./company-skeleton";
import styles from "./page.module.css";

/** Null for a company we don't know; throws when the API can't be reached. */
const getCompany = cache((slug: string) => readPublic<CompanyDetail>(`/api/companies/${encodeURIComponent(slug)}`));

/** Like a job's page: a company we don't know ends here, so a crawler gets a real 404. */
export async function generateMetadata({ params }: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const company = await getCompany(decodeURIComponent((await params).slug));
  if (!company) notFound();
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

async function Company({ params }: { params: PageProps<"/companies/[slug]">["params"] }) {
  const company = await getCompany(decodeURIComponent((await params).slug));
  if (!company) notFound();
  const jobs = company.jobs ? await readPublicOr<JobResults>(jobsApiPath({ ...NO_FILTERS, company: company.slug })) : null;
  return <CompanyDetails view={{ company: toPublicCompany(company), summary: facts(company), jobs: jobs && toList(jobs) }} />;
}
