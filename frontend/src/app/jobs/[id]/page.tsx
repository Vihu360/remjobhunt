import { ArrowRight, Bell, Building, Building2, CalendarDays, ChevronRight, Clock, ExternalLink, GraduationCap, House, Lock, MapPin, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { AdSlots } from "@/components/ad-slots";
import { BackToJobs } from "@/components/back-to-jobs";
import { CompanyLogo } from "@/components/company-logo";
import { Description } from "@/components/description";
import { HiringContacts } from "@/components/hiring-contacts";
import { PremiumButton } from "@/components/premium";
import { SaveButton } from "@/components/save-button";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import type { AdSpace } from "@/lib/ads";
import { apiFetch, getJson } from "@/lib/api";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { ago, categoryLabel, companyHref, experienceRange, filtersToHref, formatExperience, formatPay, jobHref, jobIdFrom, WORKPLACES, type JobDetail } from "@/lib/jobs";
import { OPEN_GRAPH, SITE_NAME } from "@/lib/site";
import { breadcrumbLd, jobPostingLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/json-ld";
import { JobSkeleton } from "./job-skeleton";
import { jobProps, tracked } from "@/lib/tracking";
import styles from "./page.module.css";

/** Null when the job is no longer listed; throws when the API can't be reached. */
const getJob = cache(async (id: string): Promise<JobDetail | null> => {
  const response = await apiFetch(`/api/jobs/${encodeURIComponent(id)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Jobs API answered ${response.status}`);
  return response.json();
});

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const job = await getJob(jobIdFrom((await params).id)).catch(() => null);
  if (!job) return { title: `Job not found · ${SITE_NAME}`, robots: { index: false } };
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
  return (
    <>
      <div className={styles.top}><SiteHeader /></div>
      <main className={styles.main}>
        <BackToJobs className={styles.back} />
        <Suspense fallback={<JobSkeleton />}>
          <Job params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

const SYSTEMS: Record<JobDetail["source"], string> = {
  greenhouse: "Greenhouse", ashby: "Ashby", lever: "Lever", bamboohr: "BambooHR", workday: "Workday", workable: "Workable",
  smartrecruiters: "SmartRecruiters", personio: "Personio", recruitee: "Recruitee", breezy: "Breezy HR", rippling: "Rippling", gem: "Gem",
  teamtailor: "Teamtailor", pinpoint: "Pinpoint", oracle: "Oracle", keka: "Keka", zoho: "Zoho Recruit", ycombinator: "Y Combinator",
};

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const sincePosted = (iso: string) => ago(iso, Date.now());

/** "Today", "Yesterday" or "5 days ago". */
function age(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

const posted = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

async function Job({ params }: { params: PageProps<"/jobs/[id]">["params"] }) {
  const { id } = await params;
  const [job, ads] = await Promise.all([getJob(jobIdFrom(id)), getJson<AdSpace>("/api/ads")]);
  if (!job) notFound();

  const Icon = CATEGORY_ICONS[job.category];
  const label = categoryLabel(job.category);
  // Premium: the API sends no apply link without it.
  const host = job.applyUrl && new URL(job.applyUrl).hostname.replace(/^www\./, "");
  const { companyJobs, companyRoles, categoryJobs } = job.related;
  const companyPage = companyHref(job.companySlug);
  const split = job.cities.length > 0 && job.countries.length > 0;

  return (
    <div className={styles.layout}>
      <JsonLd data={jobPostingLd(job)} />
      <JsonLd data={breadcrumbLd([["Home", "/"], ["Jobs", "/jobs"], [`${job.title} at ${job.company}`, jobHref(job.id)]])} />
      <section className={styles.summary} data-category={job.category} aria-labelledby="job-title">
        <div className={styles.company}>
          <CompanyLogo name={job.company} src={job.companyLogo} className={styles.mark} />
          <div>
            <p className={styles.companyName}><Link href={companyPage}>{job.company}</Link></p>
            <p>Posted {posted.format(new Date(job.postedAt))}</p>
          </div>
          {companyJobs > 1 && (
            <Link href={companyPage} className={styles.roles}>{companyJobs} open roles <ChevronRight size={18} aria-hidden /></Link>
          )}
        </div>
        <h1 id="job-title">{job.title}</h1>
        <p className={job.salary ? styles.pay : styles.noPay}>{job.salary ? formatPay(job.salary) : "Pay not listed"}</p>
        <ul className={styles.chips} aria-label="Job facts">
          {/* Labelled, as descriptions often name other places too, such as a head office. */}
          <li>
            <MapPin size={18} aria-hidden />
            <span className={styles.where}>
              <small>{job.workplace === "remote" ? "Hires in" : "Job location"} (from the company’s listing)</small> {job.hiresIn}
            </span>
          </li>
          <li><House size={18} aria-hidden /> {job.workplace === "onsite" ? "On-site: at the office" : job.workplace === "hybrid" ? "Hybrid: some days at the office" : job.anywhere ? "Remote, open worldwide" : "Remote"}</li>
          {job.type && <li><Clock size={18} aria-hidden /> {job.type}</li>}
          <li><Icon size={18} aria-hidden /> {label}</li>
        </ul>
        {categoryJobs > 1 && (
          <Link href={filtersToHref({ category: job.category })} className={styles.more}>
            <span>See {(categoryJobs - 1).toLocaleString("en")} more {label === "Other" ? "remote" : label.toLowerCase().replace(/\bai\b/, "AI")} jobs</span>
            <ArrowRight size={20} aria-hidden />
          </Link>
        )}
      </section>

      <aside className={styles.aside} aria-label="Apply">
        <section className={styles.apply}>
          <h2>Apply for this role</h2>
          {!job.applyUrl ? (
            <p>The link to apply for this role at {job.company} comes with premium.</p>
          ) : job.source === "ycombinator" ? (
            <p>
              {job.company} hires through Y Combinator’s Work at a Startup. Applying there needs a free YC account. Nothing goes through us.
            </p>
          ) : (
            <p>
              Applications go to {job.company}’s own careers page. Nothing goes through us.
            </p>
          )}
          {job.applyUrl ? (
            <a className={`button ${styles.applyButton}`} href={job.applyUrl} target="_blank" rel="noopener noreferrer"
              {...tracked("apply_clicked", { ...jobProps(job), hiring_system: job.source })}>
              Apply now <ExternalLink size={18} aria-hidden />
            </a>
          ) : (
            <PremiumButton className={`button ${styles.applyButton}`} source="apply_link"><Lock size={18} aria-hidden /> Unlock the apply link</PremiumButton>
          )}
          <SaveButton id={job.id} className={`button ${styles.save}`} linkClass={styles.savedLink} />
          <HiringContacts job={job} unlockClass={styles.unlock} />
        </section>

        <section className={`${styles.card} ${styles.glance}`} aria-labelledby="glance-title">
          <h2 id="glance-title">At a glance</h2>
          <dl className={styles.facts}>
            <div><dt><CalendarDays size={18} aria-hidden /> Posted</dt><dd>{age(job.postedAt)} <span>{posted.format(new Date(job.postedAt))}</span></dd></div>
            <div><dt><House size={18} aria-hidden /> Work setup</dt><dd>{WORKPLACES[job.workplace]}{job.workplace === "remote" && job.anywhere ? ", worldwide" : ""}</dd></div>
            {job.cities.length > 0 && <div><dt><Building size={18} aria-hidden /> {job.cities.length > 1 ? "Cities" : "City"}</dt><dd>{job.cities.join(", ")}</dd></div>}
            {/* The company's own words for the place, unless the city and country already say it. */}
            <div><dt><MapPin size={18} aria-hidden /> {split ? (job.countries.length > 1 ? "Countries" : "Country") : "Hires in"}</dt><dd>{split ? job.countries.map((code) => countryNames.of(code)).join(", ") : job.hiresIn}</dd></div>
            <div><dt><Clock size={18} aria-hidden /> Job type</dt><dd>{job.internship ? <><Link href={filtersToHref({ kind: "internship" })}>Internship</Link>{job.type && !/intern/i.test(job.type) && <span> {job.type}</span>}</> : job.type ?? "Not stated"}</dd></div>
            <div><dt><GraduationCap size={18} aria-hidden /> Experience</dt><dd>{job.experienceYears === null ? "Not stated" : <Link href={filtersToHref({ experience: [experienceRange(job.experienceYears)] })}>{formatExperience(job.experienceYears)}</Link>}</dd></div>
            <div><dt><Icon size={18} aria-hidden /> Category</dt><dd><Link href={filtersToHref({ category: job.category })}>{label}</Link></dd></div>
            <div><dt><Wallet size={18} aria-hidden /> Pay</dt><dd>{job.salary ? formatPay(job.salary) : "Not listed"}</dd></div>
            <div><dt><Building2 size={18} aria-hidden /> Open roles</dt><dd>{companyJobs > 1 ? <Link href={companyPage}>{companyJobs} at {job.company}</Link> : `Only this one at ${job.company}`}</dd></div>
          </dl>
          <p className={styles.listedOn}>Listed on {job.company}’s {SYSTEMS[job.source]} job board. We check it every hour and take the job down once it closes.</p>
        </section>

        <section className={`${styles.card} ${styles.nudge}`}>
          <h2>Not quite right?</h2>
          <p>Get an email when new {label === "Other" ? "" : `${label.toLowerCase().replace(/\bai\b/, "AI")} `}jobs like this one are posted.</p>
          <Link href="/#alerts" className={styles.alert}><Bell size={17} aria-hidden /> Get job alerts</Link>
        </section>

        {companyRoles.length > 0 && (
          <section className={styles.card}>
            <h2>More at {job.company}</h2>
            <ul className={styles.roleList}>
              {companyRoles.map((role) => (
                <li key={role.id}>
                  <Link href={jobHref(role.id)} {...tracked("job_opened", { job_id: role.id, job_title: role.title, company: job.company, from: "same_company" })}><strong>{role.title}</strong><span>{role.hiresIn}</span></Link>
                </li>
              ))}
            </ul>
            <Link href={companyPage} className={styles.all}>About {job.company}{companyJobs > companyRoles.length + 1 ? ` and all ${companyJobs} roles` : ""}</Link>
          </section>
        )}
      </aside>

      {/* The same ads as on the jobs page. */}
      {ads && <div className={styles.ads}><AdSlots space={ads} /></div>}

      <section className={styles.about} aria-labelledby="about-title">
        <div className={styles.aboutHead}>
          <h2 id="about-title">About the role</h2>
          <Link href="/#alerts" className={styles.alert}><Bell size={17} aria-hidden /> Job alerts</Link>
        </div>
        {job.locked?.includes("fullDescription") ? (
          <>
            <div className={`${styles.description} ${styles.opening}`}><Description lines={job.description} /></div>
            <div className={styles.readOn}>
              <h3>There’s more to this role</h3>
              <p>Read the full description, with what you’d do and what {job.company} is looking for.</p>
              <PremiumButton className="button" source="full_description"><Lock size={18} aria-hidden /> Unlock the full description</PremiumButton>
            </div>
          </>
        ) : (
          <div className={styles.description}>
            {job.fullDescription?.length ? <Description lines={job.fullDescription} /> : <p>{job.company} didn’t include a description. It may be on their careers page.</p>}
          </div>
        )}
        <p className={styles.source}>
          Copied from {job.company}’s job board{host && ` on ${host}`}. If anything here differs, the company’s page is right.
        </p>
      </section>

      {job.related.similar.length > 0 && (
        <section className={styles.similar} aria-labelledby="similar-title">
          <div className={styles.similarHead}>
            <h2 id="similar-title">Similar jobs</h2>
            <Link href={filtersToHref({ category: job.category })} className={styles.all}>See all {label} jobs</Link>
          </div>
          <ul className={styles.similarList}>
            {job.related.similar.map((other) => (
              <li key={other.id} className={styles.similarCard} data-category={other.category}>
                <CompanyLogo name={other.company} src={other.companyLogo} className={styles.similarMark} />
                <div className={styles.similarRole}>
                  <h3><Link href={jobHref(other.id)} {...tracked("job_opened", { ...jobProps(other), from: "similar_jobs" })}>{other.title}</Link></h3>
                  <p className={styles.similarWhere}>
                    <strong>{other.company}</strong>
                    <span data-workplace={other.workplace}>{WORKPLACES[other.workplace]}</span> {other.hiresIn}
                  </p>
                </div>
                <div className={styles.similarFacts}>
                  <p className={other.salary ? styles.similarPay : styles.similarNoPay}>{other.salary ? formatPay(other.salary) : "Pay not listed"}</p>
                  <p className={styles.similarPosted}><Clock size={14} aria-hidden /><span className="visually-hidden">Posted </span>{sincePosted(other.postedAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
