import Image from "next/image";
import { ArrowRight, Banknote, Check, Globe2, Hourglass, Mail, Phone, UsersRound } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { CityWindows } from "@/components/city-windows";
import { Mascot } from "@/components/mascot";
import { JobsInNumbers, KnownCompanies, LatestPay } from "@/components/home-sections";
import { HomeWindow, HomeWindowSkeleton } from "@/components/home-window";
import { SearchForm, UrlSearchForm } from "@/components/search-form";
import { SignupForm } from "@/components/signup-form";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { JsonLd } from "@/components/json-ld";
import { STARTING_PRICE } from "@/lib/plans";
import { faqLd, organizationLd, websiteLd } from "@/lib/structured-data";
import styles from "./page.module.css";

export const metadata = { alternates: { canonical: "/" } };

const POPULAR = ["Engineer", "Designer", "Product manager", "Europe", "Support"];

const PROMISES = [
  { question: "What is RemjobHunt?", answer: "RemjobHunt is a job board for remote, hybrid and startup jobs. It lists open roles from companies’ own careers pages in one place, so you can filter them by country, type of work, experience and pay." },
  { question: "Is RemjobHunt free?", answer: `Searching, filtering and browsing jobs is free. Premium starts at ${STARTING_PRICE} and adds full job descriptions, the apply link on every job, company pages with every open role, founder details and saved jobs.` },
  { question: "Who is hiring?", answer: "The company itself. RemjobHunt isn’t a recruiter: every job comes from the hiring company, and you apply on its own site." },
  { question: "Where can I work from?", answer: "Each job names the countries or regions the company hires in, or says it hires anywhere in the world. Pick your country in the filters to see only the jobs open to you." },
  { question: "What do the jobs pay?", answer: "The card shows the range in the company’s currency whenever the company publishes one. You can also sort by highest pay, or compare typical pay by role on our salaries page." },
  { question: "How is it different from other job boards?", answer: "Jobs link directly to the company’s own hiring page. We collect them from careers pages, hide repeats of the same role, and remove jobs once they close or are 15 days old." },
];

const TICKS = ["No account needed to search", "Nothing older than 15 days", "Direct links to company hiring pages"];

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
          <div className={styles.heroInner}>
            <h1>Find your next <em>remote role.</em></h1>
            <ul className={styles.ticks}>{TICKS.map((tick) => <li key={tick}><Check size={15} strokeWidth={3} aria-hidden /><span>{tick}</span></li>)}</ul>
            <Suspense fallback={<SearchForm />}><UrlSearchForm /></Suspense>
            <p className={styles.popular}>
              Popular searches {POPULAR.map((word) => <Link key={word} href={`/jobs?q=${encodeURIComponent(word)}`}>{word}</Link>)}
            </p>
            <p className={styles.intro}>Open roles from company careers pages, with published pay and hiring contacts where available.</p>
          </div>
          <div id="jobs" className={styles.stage}>
            <Image src="/images/alpine-lake.webp" alt="" fill preload sizes="(max-width: 1320px) 100vw, 1320px" className={styles.cover} />
            <div className={styles.remis}><Mascot mood="wave" /><Mascot mood="search" /><Mascot mood="cheer" /></div>
            <Suspense fallback={<HomeWindowSkeleton />}><HomeWindow /></Suspense>
          </div>
        </section>

        <Suspense><KnownCompanies /></Suspense>
        <Suspense><JobsInNumbers /></Suspense>

        <section aria-labelledby="before" className={styles.before}>
          <h2 id="before">Know more before you apply.</h2>
          <div className={styles.tiles}>
            <div className={styles.tile}>
              <div className={styles.days} aria-hidden="true">{Array.from({ length: 15 }, (_, i) => <i key={i} />)}</div>
              <h3><Hourglass size={20} aria-hidden />Gone after 15 days</h3>
              <p>Old listings waste your evening. We remove a job when the company closes it, or once it’s 15 days old.</p>
            </div>
            <div className={styles.tile}>
              <Suspense fallback={<div className={styles.pays} />}><LatestPay /></Suspense>
              <h3><Banknote size={20} aria-hidden />Pay on the card</h3>
              <p>When a company publishes a range, you see it before you click. Sort by highest pay, or <Link href="/remote-salaries">compare pay by role</Link>.</p>
            </div>
            <div className={styles.people}>
              <div>
                <h3 id="hiring-team">Reach the people behind the role.</h3>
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
            </div>
          </div>
        </section>

        <section id="world-clocks" aria-label="World clocks" className={styles.windows}>
          <span><Globe2 size={16} aria-hidden /> World clocks</span>
          <CityWindows />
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
