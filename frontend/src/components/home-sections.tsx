import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { getPlaces } from "@/lib/cached";
import { number } from "@/lib/insights";
import { companyHref, formatPay } from "@/lib/jobs";
import { placeHref } from "@/lib/places";
import { CompanyLogo } from "./company-logo";
import { getHomeJobs } from "./home-window";
import styles from "@/app/page.module.css";

/**
 * Companies we follow that people know, by the name in their page's address. Picked by hand, each with a logo that reads well in a small circle:
 * those with the most jobs are mostly hospitals and hotels. The words beside them don't say they're hiring today.
 */
const KNOWN: [slug: string, name: string][][] = [
  [["gitlab", "GitLab"], ["stripe", "Stripe"], ["supabase", "Supabase"], ["figma", "Figma"], ["cohere", "Cohere"], ["hugging-face", "Hugging Face"], ["1password", "1Password"], ["cloudflare", "Cloudflare"], ["vercel", "Vercel"], ["elevenlabs", "ElevenLabs"], ["okx", "OKX"]],
  [["anthropic", "Anthropic"], ["zapier", "Zapier"], ["mistral-ai", "Mistral AI"], ["notion", "Notion"], ["discord", "Discord"], ["perplexity", "Perplexity"], ["kraken", "Kraken"], ["webflow", "Webflow"], ["synthesia", "Synthesia"], ["airtable", "Airtable"], ["doctolib", "Doctolib"]],
];

/** Two rows of companies drifting past. Each row is drawn twice so it can loop; the copy is hidden from screen readers and the keyboard. */
export async function KnownCompanies() {
  const results = await getHomeJobs();
  return (
    <section className={styles.known} aria-labelledby="known">
      <h2 id="known">We follow {results ? `${number(results.companies)} companies` : "thousands of companies"} and read their jobs from their own careers pages</h2>
      <div className={styles.tracks}>{KNOWN.map((row, i) => (
        <div key={i} className={styles.track}>
          {[false, true].map((copy) => (
            <ul key={String(copy)} aria-hidden={copy || undefined}>
              {row.map(([slug, name]) => (
                <li key={slug}>
                  <Link href={companyHref(slug)} prefetch={false} tabIndex={copy ? -1 : undefined}>
                    <CompanyLogo name={name} src={`/api/logos/${slug}.webp`} className={styles.knownLogo} />{name}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      ))}</div>
    </section>
  );
}

/** Pay from the latest remote jobs, as their cards show it. */
export async function LatestPay() {
  const jobs = (await getHomeJobs())?.jobs ?? [];
  const pays = [...new Set(jobs.flatMap((job) => job.salary ? [formatPay(job.salary)] : []))].slice(0, 4);
  return pays.length > 0 && <ul className={styles.pays} aria-label="Pay on some of the latest remote jobs">{pays.map((pay) => <li key={pay}>{pay}</li>)}</ul>;
}

/** How much there is, and where, in numbers from the last import. Left out while the API is away. */
export async function JobsInNumbers() {
  const [places, results] = await Promise.all([getPlaces(), getHomeJobs()]);
  if (!places || !results) return null;
  const countries = places.countries.toSorted((a, b) => b.remote - a.remote).slice(0, 7);
  const most = countries[0]?.remote || 1;
  return (
    <section className={styles.numbers} aria-labelledby="numbers">
      <div className={styles.panel}>
        <div>
          <h2 id="numbers">All those careers pages,<br />one search.</h2>
          <p>We check companies’ careers pages through the day, so you don’t have to open them one by one.</p>
          <dl className={styles.stats}>
            <div><dt>open jobs right now</dt><dd>{number(places.jobs)}</dd></div>
            <div><dt>of them fully remote</dt><dd>{number(results.matching)}</dd></div>
            <div><dt>open to people anywhere</dt><dd>{number(places.anywhere)}</dd></div>
            <div><dt>days: the oldest job we show</dt><dd>{places.days}</dd></div>
          </dl>
        </div>
        <div className={styles.where}>
          <h3>Where the remote jobs are</h3>
          <ol>
            {countries.map((c) => (
              <li key={c.code}>
                <Link href={placeHref(c.slug)} prefetch={false}>
                  <span>{c.name}</span><strong>{number(c.remote)}</strong>
                  <i aria-hidden="true" style={{ width: `${Math.max(2, (c.remote / most) * 100)}%` }} />
                </Link>
              </li>
            ))}
          </ol>
          <Link href="/places">See every country and city <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}
