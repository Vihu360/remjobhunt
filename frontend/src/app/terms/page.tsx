import Link from "next/link";
import { InfoPage, infoMetadata } from "@/components/info-page";
import styles from "@/components/info-page.module.css";
import { SITE_NAME } from "@/lib/site";

const PATH = "/terms";

export const metadata = infoMetadata(PATH, `Terms of Use · ${SITE_NAME}`,
  `The rules for using ${SITE_NAME}. Copying, scraping, reselling or training AI models on its data is strictly prohibited.`);

export default function TermsPage() {
  return (
    <InfoPage path={PATH} name="Terms" title="Terms of use">
      <p className={styles.note}>Last updated December 27, 2026</p>
      <p className={styles.lead}>
        {SITE_NAME} is for people looking for a job. Copying its data in bulk is strictly prohibited, whether you do it by hand, with a script or through someone else. By using the site you agree to these terms.
      </p>
      <section>
        <h2>What you may do</h2>
        <ul className={styles.list}>
          <li>Search and read the site to find work for yourself, and apply to the jobs you find.</li>
          <li>Share a link to a page, or send a job to a friend.</li>
          <li>Quote a figure from our salary or remote work reports, with a link to the page it came from.</li>
        </ul>
      </section>
      <section>
        <h2>What you may not do</h2>
        <ul className={styles.list}>
          <li>Scrape, crawl, harvest or bulk download any part of the site, by any means, including bots, scripts, browser extensions and AI agents.</li>
          <li>Copy our lists of jobs, companies, founders or contacts into a database, spreadsheet, feed or another website.</li>
          <li>Republish, sell, license or share the data, or build a product or service from it.</li>
          <li>Use the site to train, fine-tune or test AI models, or to build a dataset for them.</li>
          <li>Get around our limits, premium locks or blocks, for example with several accounts, shared logins or changing addresses.</li>
          <li>Use the contacts on the site for sales, marketing or bulk messages.</li>
        </ul>
        <p>This covers every page, the sitemaps, the API behind the site and what premium opens. Paying for premium gives you access for your own job search, not a right to copy.</p>
      </section>
      <section>
        <h2>Search engines</h2>
        <p>Search engines may read the pages our <a href="/robots.txt">robots.txt</a> allows, only to list them and link to them in search results. Any other automated access needs our written permission first.</p>
      </section>
      <section>
        <h2>What we do about copying</h2>
        <p>We limit how much one visitor or account can open, and we watch for bulk reading. We may block access or close an account that breaks these terms, and take legal action over copied data.</p>
      </section>
      <section>
        <h2>The jobs themselves</h2>
        <p>Job posts are written by the companies that are hiring, and their names, logos and words belong to them. What we protect is the collection: how the jobs are found, checked, sorted and brought together. Jobs change and close, so check the company’s own page before you apply. We can’t promise that a listing is accurate or still open.</p>
      </section>
      <section>
        <h2>Premium</h2>
        <p>Premium renews at the price shown when you bought it until you turn renewal off, and you keep it until the end of the time you’ve paid for. It’s for one person. See <Link href="/pricing">pricing</Link> for what it includes.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>We may change these terms. The date at the top says when they last changed, and using the site after that means you accept them.</p>
      </section>
    </InfoPage>
  );
}
