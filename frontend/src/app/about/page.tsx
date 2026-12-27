import Link from "next/link";
import { InfoPage, infoMetadata } from "@/components/info-page";
import styles from "@/components/info-page.module.css";
import { STARTING_PRICE } from "@/lib/plans";
import { SITE_NAME } from "@/lib/site";

const PATH = "/about";

export const metadata = infoMetadata(PATH, `About ${SITE_NAME}`,
  `${SITE_NAME} is a job board for remote, hybrid and startup jobs from companies’ own careers pages. What it lists, what is free and how to use it.`);

export default function AboutPage() {
  return (
    <InfoPage path={PATH} name="About" title={`About ${SITE_NAME}`}>
      <p className={styles.lead}>
        {SITE_NAME} is a job board for remote, hybrid and startup jobs. It brings together open roles from companies’ own careers pages, shows where each one hires and what it pays when the company says, and sends you to the company to apply.
      </p>
      <section>
        <h2>What you’ll find here</h2>
        <p>Jobs from startups and large employers, in every type of work from software to healthcare. Each job shows the countries it hires in, whether it’s remote, hybrid or on-site, the experience it asks for, and the pay range if the company publishes one.</p>
        <p>We check for changes every hour. A job leaves the site when the company closes it, or 15 days after it was posted, and repeats of the same role are hidden.</p>
      </section>
      <section>
        <h2>What’s free and what’s premium</h2>
        <p>Searching, filtering and browsing are free. Premium starts at {STARTING_PRICE} and adds full job descriptions, the apply link on every job, company pages with every open role, founder details and saved jobs. You can cancel anytime. <Link href="/pricing">See the plans</Link>.</p>
      </section>
      <section>
        <h2>What we aren’t</h2>
        <p>{SITE_NAME} isn’t a recruiter or an employer. We don’t take applications or decide who gets hired, and companies don’t pay to have their jobs listed. Ads are kept separate from job listings.</p>
      </section>
      <nav className={styles.links} aria-label="More">
        <Link href="/jobs">Browse all jobs</Link>
        <Link href="/companies">See the companies</Link>
        <Link href="/remote-salaries">Compare remote salaries</Link>
        <Link href="/remote-work-report">Read the remote work report</Link>
      </nav>
    </InfoPage>
  );
}
