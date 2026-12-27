import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { roles, type CompanyStub } from "@/lib/companies";
import { readPublic } from "@/lib/public-api";
import { SITE_NAME } from "@/lib/site";
import { CompanyView } from "./company-view";
import { CompanySkeleton } from "./company-skeleton";
import styles from "./page.module.css";

/** What everyone may see of a company, and nothing else the API might send. Null for one we don't know; throws when the API can't be reached. */
const getCompany = cache(async (slug: string): Promise<CompanyStub | null> => {
  const company = await readPublic<CompanyStub>(`/api/companies/${encodeURIComponent(slug)}`);
  return company && { slug: company.slug, name: company.name, logo: company.logo, jobs: company.jobs };
});

/** Like a job's page: a company we don't know ends here, so a crawler gets a real 404. */
export async function generateMetadata({ params }: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const company = await getCompany(decodeURIComponent((await params).slug));
  if (!company) notFound();
  return {
    title: `${company.name}: ${company.jobs ? roles(company.jobs) : "no recent openings"} · ${SITE_NAME}`,
    description: company.jobs ? `${company.name} has ${roles(company.jobs)} on ${SITE_NAME}, from its own careers page.` : `${company.name} has no recent openings on ${SITE_NAME}.`,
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

async function Company({ params }: { params: PageProps<"/companies/[slug]">["params"] }) {
  const company = await getCompany(decodeURIComponent((await params).slug));
  if (!company) notFound();
  return <CompanyView company={company} />;
}
