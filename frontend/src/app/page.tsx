import Image from "next/image";
import { ArrowRight, Globe2, Mail, Phone, UsersRound } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { CityWindows } from "@/components/city-windows";
import { Mascot } from "@/components/mascot";
import { LatestJobs } from "@/components/jobs-section";
import { SearchForm, UrlSearchForm } from "@/components/search-form";
import { SignupForm } from "@/components/signup-form";
import { JobCardsSkeleton } from "@/components/skeleton";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { JsonLd } from "@/components/json-ld";
import { NO_FILTERS, type JobFilters } from "@/lib/jobs";
import { faqLd, organizationLd, websiteLd } from "@/lib/structured-data";
import styles from "./page.module.css";

export const metadata = { alternates: { canonical: "/" } };

const POPULAR = ["Engineer", "Designer", "Product manager", "Europe", "Support"];

// The price is also in the API’s PLANS: change both.
const PROMISES = [
  { question: "What is RemjobHunt?", answer: "RemjobHunt is a job board for remote, hybrid and startup jobs. It lists open roles from companies’ own careers pages in one place, so you can filter them by country, type of work, experience and pay." },
  { question: "Is RemjobHunt free?", answer: "Searching, filtering and browsing jobs is free. Premium starts at $18 for two weeks and adds full job descriptions, the apply link on every job, company links, founder details and saved jobs." },
  { question: "Who is hiring?", answer: "The company itself. RemjobHunt isn’t a recruiter: every job comes from the hiring company, and you apply on its own site." },
  { question: "Where can I work from?", answer: "Each job names the countries or regions the company hires in, or says it hires anywhere in the world. Pick your country in the filters to see only the jobs open to you." },
  { question: "What do the jobs pay?", answer: "The card shows the range in the company’s currency whenever the company publishes one. You can also sort by highest pay, or compare typical pay by role on our salaries page." },
  { question: "How is it different from other job boards?", answer: "Companies don’t pay to be listed here. We collect jobs from their careers pages, hide repeats of the same role, and remove jobs once they close or are 15 days old." },
];

const LATEST: JobFilters = { ...NO_FILTERS, workplace: ["remote"] };

/** The same for everyone. An old address with a search or filter on it goes to /jobs: redirects in next.config.ts. */
export default function Home() {
  return (
    <>
      <SiteHeader />
      <JsonLd data={organizationLd()} />
      <JsonLd data={websiteLd()} />
      <JsonLd data={faqLd(PROMISES)} />
      <main>
        <section className={styles.hero}>
          <Image src="/images/alpine-lake.webp" alt="" fill preload sizes="100vw" className={styles.cover} />
          <div className={styles.heroInner}>
            <h1>Find your next<br /><em>remote role.</em></h1>
            <p className={styles.intro}>Open roles from company careers pages, with published pay and hiring contacts where available.</p>
            <Suspense fallback={<SearchForm />}><UrlSearchForm /></Suspense>
            <p className={styles.popular}>
              Popular searches {POPULAR.map((word) => <Link key={word} href={`/jobs?q=${encodeURIComponent(word)}`}>{word}</Link>)}
            </p>
          </div>
        </section>

        <section id="world-clocks" aria-label="World clocks" className={styles.windows}>
          <span><Globe2 size={16} aria-hidden /> World clocks</span>
          <CityWindows />
        </section>
        <section id="jobs" className={styles.jobs}>
          <div className={styles.previewHeading}>
            <h2>Latest remote jobs</h2>
            <Link className="button" href="/jobs?workplace=remote">Show all remote jobs <ArrowRight size={18} aria-hidden /></Link>
          </div>
          <Suspense fallback={<JobCardsSkeleton count={6} preview />}>
            <LatestJobs filters={LATEST} />
          </Suspense>
        </section>

        <section aria-labelledby="hiring-team" className={styles.contacts}>
          <div className={styles.contactIntro}>
            <h2 id="hiring-team">Reach the people behind the role.</h2>
            <p>Have a question before you apply? Look for “Founders and hiring contacts” on the job page. Each contact comes with the context the hiring team shared.</p>
          </div>
          <dl>
            <div>
              <dt><UsersRound size={20} aria-hidden />Founders</dt>
              <dd>Read a founder’s profile or go straight to their hiring post, where we’ve found one. Founder details come with premium.</dd>
            </div>
            <div>
              <dt><Mail size={20} aria-hidden />HR and recruiting emails</dt>
              <dd>When an employer publishes a hiring inbox, you can email the team from the listing. Xsolla lists <a href="mailto:careers@xsolla.com">careers@xsolla.com</a> for questions about its hiring practices.</dd>
              <dd><Link href="/jobs?q=xsolla">Explore Xsolla roles <ArrowRight size={15} aria-hidden /></Link></dd>
            </div>
            <div>
              <dt><Phone size={20} aria-hidden />Recruiting phone numbers</dt>
              <dd>If a posting invites candidates to call its hiring team, tap the published number on the job page. The employer’s instructions appear alongside it.</dd>
            </div>
          </dl>
        </section>

        <section className={styles.promises}>
          <h2>Questions about RemjobHunt</h2>
          <dl>
            {PROMISES.map(({ question, answer }) => (
              <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>
            ))}
          </dl>
        </section>

        <section id="hire" className={styles.hire}>
          <h2>Hiring across time zones?</h2>
          <div>
            <p>Post your remote roles with pay and core hours up front. Posting isn’t open yet. Leave your email and we’ll tell you when it is.</p>
            <SignupForm kind="employer" button="Tell me when it opens" done="You’re on the list. We’ll email you when posting opens." />
          </div>
        </section>

        <section id="alerts" className={styles.alerts}>
          <div>
            <h2>Log off. We’ll keep looking.</h2>
            <p>Join the list for job alerts and we’ll email you once they start.</p>
            <SignupForm kind="candidate" button="Get job alerts" done="You’re on the list. Enjoy your evening." />
          </div>
          <Mascot mood="search" className={styles.mascot} />
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
