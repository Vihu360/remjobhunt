"use client";

import { ArrowRight, Bell, Building, Building2, CalendarDays, ChevronRight, Clock, ExternalLink, GraduationCap, House, LoaderCircle, Lock, MapPin, Wallet } from "lucide-react";
import Link from "next/link";
import { AdSlots } from "@/components/ad-slots";
import { CompanyLogo } from "@/components/company-logo";
import { Description } from "@/components/description";
import { HiringContacts } from "@/components/hiring-contacts";
import { JsonLd } from "@/components/json-ld";
import { PremiumButton } from "@/components/premium";
import { SaveButton } from "@/components/save-button";
import type { AdSpace } from "@/lib/ads";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { ago, categoryLabel, companyHref, experienceRange, filtersToHref, formatExperience, formatPay, jobHref, needsYcAccount, WORKPLACES, type JobPremium, type PublicJob } from "@/lib/jobs";
import { breadcrumbLd, jobPostingLd } from "@/lib/structured-data";
import { jobProps, tracked } from "@/lib/tracking";
import { useUnlocked } from "@/lib/unlocked";
import styles from "./page.module.css";

/** A job as its page shows it, with the words the server works out so they're the same in every browser. */
export interface JobView {
  job: PublicJob;
  /** "Dec 24, 2026" */
  postedOn: string;
  /** "Today", "Yesterday" or "5 days ago". */
  age: string;
  countryNames: string;
  /** When the page was made: other jobs' ages are counted from it. */
  now: number;
}

/**
 * The job's page. It's rendered on the server like any other, text and structured data included. It's a client
 * component so that the page's data holds the job once, instead of every element again: that copy was most of the
 * page's size. Only what everyone may see is in it; premium is asked for by the browser (useUnlocked).
 */
export function JobDetails({ view: { job, postedOn, age, countryNames, now }, ads }: { view: JobView; ads: AdSpace | null }) {
  const { data: more, waiting, failed, retry } = useUnlocked<JobPremium>(`/api/jobs/${encodeURIComponent(job.id)}`, Boolean(job.locked?.length));
  const applyUrl = more?.applyUrl;
  const full = more?.fullDescription;

  const Icon = CATEGORY_ICONS[job.category];
  const label = categoryLabel(job.category);
  const { companyJobs, categoryJobs } = job.related;
  const companyRoles = more?.related.companyRoles ?? [];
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
            <p>Posted {postedOn}</p>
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
          {!applyUrl ? (
            <p>{waiting ? "Opening the apply link…" : failed ? "The apply link didn’t load just now." : <>The link to apply for this role at {job.company} comes with premium.</>}</p>
          ) : needsYcAccount(applyUrl) ? (
            <p>
              {job.company} hires through Y Combinator’s Work at a Startup. Applying there needs a free YC account. Nothing goes through us.
            </p>
          ) : (
            <p>
              Applications go to {job.company}’s own careers page. Nothing goes through us.
            </p>
          )}
          {applyUrl ? (
            <a className={`button ${styles.applyButton}`} href={applyUrl} target="_blank" rel="noopener noreferrer"
              {...tracked("apply_clicked", jobProps(job))}>
              Apply now <ExternalLink size={18} aria-hidden />
            </a>
          ) : waiting ? (
            <button type="button" className={`button ${styles.applyButton}`} disabled aria-busy><LoaderCircle size={18} aria-hidden /> One moment</button>
          ) : failed ? (
            <button type="button" className={`button ${styles.applyButton}`} onClick={retry}>Try again</button>
          ) : (
            <PremiumButton className={`button ${styles.applyButton}`} source="apply_link"><Lock size={18} aria-hidden /> Unlock the apply link</PremiumButton>
          )}
          <SaveButton id={job.id} className={`button ${styles.save}`} linkClass={styles.savedLink} />
          <HiringContacts job={job} premium={more} waiting={waiting || failed} unlockClass={styles.unlock} />
        </section>

        <section className={`${styles.card} ${styles.glance}`} aria-labelledby="glance-title">
          <h2 id="glance-title">At a glance</h2>
          <dl className={styles.facts}>
            <div><dt><CalendarDays size={18} aria-hidden /> Posted</dt><dd>{age} <span>{postedOn}</span></dd></div>
            <div><dt><House size={18} aria-hidden /> Work setup</dt><dd>{WORKPLACES[job.workplace]}{job.workplace === "remote" && job.anywhere ? ", worldwide" : ""}</dd></div>
            {job.cities.length > 0 && <div><dt><Building size={18} aria-hidden /> {job.cities.length > 1 ? "Cities" : "City"}</dt><dd>{job.cities.join(", ")}</dd></div>}
            {/* The company's own words for the place, unless the city and country already say it. */}
            <div><dt><MapPin size={18} aria-hidden /> {split ? (job.countries.length > 1 ? "Countries" : "Country") : "Hires in"}</dt><dd>{split ? countryNames : job.hiresIn}</dd></div>
            <div><dt><Clock size={18} aria-hidden /> Job type</dt><dd>{job.internship ? <><Link href={filtersToHref({ kind: "internship" })}>Internship</Link>{job.type && !/intern/i.test(job.type) && <span> {job.type}</span>}</> : job.type ?? "Not stated"}</dd></div>
            <div><dt><GraduationCap size={18} aria-hidden /> Experience</dt><dd>{job.experienceYears === null ? "Not stated" : <Link href={filtersToHref({ experience: [experienceRange(job.experienceYears)] })}>{formatExperience(job.experienceYears)}</Link>}</dd></div>
            <div><dt><Icon size={18} aria-hidden /> Category</dt><dd><Link href={filtersToHref({ category: job.category })}>{label}</Link></dd></div>
            <div><dt><Wallet size={18} aria-hidden /> Pay</dt><dd>{job.salary ? formatPay(job.salary) : "Not listed"}</dd></div>
            <div><dt><Building2 size={18} aria-hidden /> Open roles</dt><dd>{companyJobs > 1 ? <Link href={companyPage}>{companyJobs} at {job.company}</Link> : `Only this one at ${job.company}`}</dd></div>
          </dl>
          <p className={styles.listedOn}>We check this job every hour and take it down once it closes.</p>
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
        {!full && job.locked?.includes("fullDescription") ? (
          <>
            <div className={`${styles.description} ${styles.opening}`}><Description lines={job.description} /></div>
            {waiting ? <p role="status">Opening the full description…</p> : failed ? <p>The full description didn’t load just now. <button type="button" className={styles.alert} onClick={retry}>Try again</button></p> : <div className={styles.readOn}>
              <h3>There’s more to this role</h3>
              <p>Read the full description, with what you’d do and what {job.company} is looking for.</p>
              <PremiumButton className="button" source="full_description"><Lock size={18} aria-hidden /> Unlock the full description</PremiumButton>
            </div>}
          </>
        ) : (
          <div className={styles.description}>
            {full?.length ? <Description lines={full} /> : <p>{job.company} didn’t include a description. It may be on their careers page.</p>}
          </div>
        )}
        <p className={styles.source}>
          Copied from company job board. If anything here differs, the company’s page is right.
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
                  <p className={styles.similarPosted}><Clock size={14} aria-hidden /><span className="visually-hidden">Posted </span>{ago(other.postedAt, now)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
