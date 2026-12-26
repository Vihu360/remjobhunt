import { Suspense } from "react";
import { aroundJobs, JobsSection } from "@/components/jobs-section";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { JobBoardSkeleton } from "@/components/skeleton";
import { SITE_NAME } from "@/lib/site";
import styles from "../page.module.css";

import type { Metadata } from "next";

const title = `Open Startup and Remote Jobs · ${SITE_NAME}`;

/**
 * Searches, filters and later pages are left out of search engines: they repeat the jobs in endless
 * combinations. robots.txt closes them too: crawlers find each job in the sitemap, and the pages under /remote-jobs/ cover the markets.
 */
export async function generateMetadata({ searchParams }: PageProps<"/jobs">): Promise<Metadata> {
  const filtered = Object.keys(await searchParams).length > 0;
  return {
    title,
    description: "Every open startup and remote job we track, from company careers pages, with pay whenever it's published. Updated every hour.",
    alternates: { canonical: "/jobs" },
    ...(filtered && { robots: { index: false, follow: true } }),
  };
}

export default function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const around = aroundJobs();
  return (
    <>
      <SiteHeader />
      <main className={styles.jobBoard} aria-label="Job listings">
        <h1 className={styles.boardTitle}>Open Startup and Remote Jobs</h1>
        <Suspense fallback={<JobBoardSkeleton />}>
          <JobsSection searchParams={searchParams} around={around} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
