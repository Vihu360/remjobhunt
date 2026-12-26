import Link from "next/link";
import { Suspense } from "react";
import { AsOf, DataTable, InfoPage, infoMetadata, WithReport } from "@/components/info-page";
import { ReportSkeleton } from "@/components/place-skeleton";
import styles from "@/components/info-page.module.css";
import { listed, money, number, paySentence, type Report } from "@/lib/insights";
import { ROLE_LANDINGS } from "@/lib/landing-roles";
import { SITE_NAME } from "@/lib/site";

const PATH = "/remote-salaries";

export const metadata = infoMetadata(PATH, `Remote Job Salaries by Role and Country · ${SITE_NAME}`,
  "What remote jobs pay now: median yearly salaries by type of work and country, from the pay ranges companies publish in open job posts.");

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

export default function RemoteSalariesPage() {
  return (
    <InfoPage path={PATH} name="Remote salaries" title="What remote jobs pay">
      <Suspense fallback={<ReportSkeleton />}>
        <WithReport>{(report) => <Salaries report={report} />}</WithReport>
      </Suspense>
    </InfoPage>
  );
}

function Salaries({ report: { at, all, roles, countries, minSample, days } }: { report: Report }) {
  const paid = roles.flatMap((r) => (r.pay ? [{ ...r, pay: r.pay }] : [])).sort((a, b) => b.pay.median - a.pay.median);
  const places = countries.flatMap((c) => (c.pay ? [{ ...c, pay: c.pay }] : []));
  const page = (id: string) => ROLE_LANDINGS.find((l) => l.category === id)?.path;
  const top = paid.slice(0, 3).map((r) => `${r.label.toLowerCase().replace(/\bai\b/, "AI")} (${money(r.pay.median, r.pay.currency)})`);
  return (
    <>
      {all.pay && (
        <p className={styles.lead}>
          What do remote jobs pay? {paySentence(all.pay)} {top.length > 0 && <>The best-paid types of work are {listed(top)}.</>} Figures from {SITE_NAME}, <AsOf at={at} />.
        </p>
      )}
      <section>
        <h2>Remote salaries by type of work</h2>
        <DataTable caption="Yearly pay in open remote jobs that publish it in US dollars, highest median first"
          head={["Type of work", "Median", "Middle half of jobs", "Jobs counted"]}
          rows={paid.map((r) => {
            const path = page(r.id);
            return {
              key: r.id,
              cells: [path ? <Link key="link" href={path}>{r.label}</Link> : r.label, money(r.pay.median, r.pay.currency),
                `${money(r.pay.low, r.pay.currency)} to ${money(r.pay.high, r.pay.currency)}`, number(r.pay.jobs)],
            };
          })} />
      </section>
      {places.length > 0 && (
        <section>
          <h2>Remote salaries by country</h2>
          <p>Remote jobs that hire in one country only, in the currency most of them pay in. More countries appear as more companies publish pay there.</p>
          <DataTable caption="Yearly pay in open remote jobs, by the country they hire in"
            head={["Country", "Median", "Middle half of jobs", "Jobs counted"]}
            rows={places.map((c) => ({
              key: c.code,
              cells: [countryNames.of(c.code), money(c.pay.median, c.pay.currency), `${money(c.pay.low, c.pay.currency)} to ${money(c.pay.high, c.pay.currency)}`, number(c.pay.jobs)],
            }))} />
        </section>
      )}
      <section>
        <h2>How to read these numbers</h2>
        <p>
          They come from pay that companies publish in their own job posts, not from surveys or estimates. We take the middle of each job’s range and count only remote jobs posted in the last {days} days.
          A figure needs at least {minSample} jobs, or we leave it out.
        </p>
        <p>
          Only {number(all.paid)} of {number(all.jobs)} open remote jobs publish pay, and most of those hire in the United States, where several states require it. Expect lower figures for the same work in many other countries.
        </p>
        <p className={styles.note}>You’re welcome to quote these figures with a link to this page.</p>
      </section>
      <nav className={styles.links} aria-label="More">
        <Link href="/jobs?workplace=remote&sort=pay">See the highest-paying remote jobs</Link>
        <Link href="/remote-work-report">Read the remote work report</Link>
      </nav>
    </>
  );
}
