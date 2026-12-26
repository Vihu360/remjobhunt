import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache, Suspense } from "react";
import { BackToJobs } from "@/components/back-to-jobs";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import type { AdSpace } from "@/lib/ads";
import { getAds } from "@/lib/cached";
import { categoryLabel, formatPay, jobHref, jobIdFrom, toPublicJob, WORKPLACES, type JobDetail } from "@/lib/jobs";
import { readPublic } from "@/lib/public-api";
import { OPEN_GRAPH, SITE_NAME } from "@/lib/site";
import { JobDetails, type JobView } from "./job-details";
import { JobSkeleton } from "./job-skeleton";
import styles from "./page.module.css";

/** Null when the job is no longer listed; throws when the API can't be reached. */
const getJob = cache((id: string) => readPublic<JobDetail>(`/api/jobs/${encodeURIComponent(id)}`));

/**
 * The job at an address. One that's gone ends here. An old address, from before addresses were made of the title and
 * company or before the title changed, goes to the one it has now: the API finds the job by either.
 */
async function findJob(param: string) {
  const given = jobIdFrom(param);
  const job = await getJob(given);
  if (!job) notFound();
  if (job.id !== given && /^[a-z0-9-]+$/.test(job.id)) permanentRedirect(jobHref(job.id));
  return job;
}

/**
 * Finds the job before anything is sent, so a crawler gets a real 404 or a real redirect (htmlLimitedBots in
 * next.config.ts). When the API can't be reached it fails instead: "try later", never "this job is gone".
 */
export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const job = await findJob((await params).id);
  const title = `${job.title} at ${job.company} · ${SITE_NAME}`;
  const description = `${WORKPLACES[job.workplace]} ${categoryLabel(job.category).toLowerCase()} job at ${job.company}. Hires in ${job.hiresIn}.${job.salary ? ` Pays ${formatPay(job.salary)}.` : ""}`;
  return {
    title,
    description,
    alternates: { canonical: jobHref(job.id) },
    openGraph: { ...OPEN_GRAPH, title, description, url: jobHref(job.id), ...(job.companyLogo && { images: [{ url: job.companyLogo, alt: job.company }] }) },
  };
}

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  // Asked for out here, so the ads are kept with the page's frame instead of being read for every job.
  const ads = getAds();
  return (
    <>
      <div className={styles.top}><SiteHeader /></div>
      <main className={styles.main}>
        <BackToJobs className={styles.back} />
        <Suspense fallback={<JobSkeleton />}>
          <Job params={params} ads={ads} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const posted = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

async function Job({ params, ads }: { params: PageProps<"/jobs/[id]">["params"]; ads: Promise<AdSpace | null> }) {
  const { id } = await params;
  const job = await findJob(id);
  return <JobDetails view={viewOf(job)} ads={await ads} />;
}

function viewOf(job: JobDetail): JobView {
  const now = Date.now();
  const at = new Date(job.postedAt);
  const days = Math.floor((now - at.getTime()) / 86_400_000);
  return {
    job: toPublicJob(job),
    postedOn: posted.format(at),
    age: days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`,
    countryNames: job.countries.map((code) => countryNames.of(code)).join(", "),
    now,
  };
}
