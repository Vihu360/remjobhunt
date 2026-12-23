import type { Metadata } from "next";
import { Suspense } from "react";
import { CompanyDirectory } from "@/components/company-directory";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { CompanyDirectorySkeleton } from "@/components/skeleton";
import { SITE_NAME } from "@/lib/site";
import styles from "./page.module.css";

/** Like /jobs: searches and later pages are left out of search engines; each company has its own page. */
export async function generateMetadata({ searchParams }: PageProps<"/companies">): Promise<Metadata> {
  const filtered = Object.keys(await searchParams).length > 0;
  return {
    title: `Companies we track · ${SITE_NAME}`,
    description: "Every company we track, with its open remote, hybrid and on-site roles.",
    alternates: { canonical: "/companies" },
    ...(filtered && { robots: { index: false, follow: true } }),
  };
}

/** Tiles for the mosaic beside the title: the colours each type of work has across the site. */
const TILES = ["engineering", "design", "", "product", "support", "marketing", "data", "", "sales", "people", "", "finance", "operations", "healthcare", "science", ""];

export default function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  return (
    <>
      <SiteHeader />
      <main>
        <section className={styles.hero}>
          <div>
            <h1>Every company<br /><em>we track.</em></h1>
            <p>Companies hiring now come first, and the rest stay listed for when they open new roles. Open one to read what it does and see its jobs in one place.</p>
          </div>
          <div className={styles.mosaic} aria-hidden="true">
            {TILES.map((category, i) => <span key={i} data-category={category || undefined} />)}
          </div>
        </section>
        <section className={styles.directory} aria-label="Companies">
          <Suspense fallback={<CompanyDirectorySkeleton />}>
            <CompanyDirectory searchParams={searchParams} />
          </Suspense>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
