import Link from "next/link";
import { Suspense } from "react";
import { AsOf, DataTable, InfoPage, infoMetadata, WithReport } from "@/components/info-page";
import { ReportSkeleton } from "@/components/place-skeleton";
import styles from "@/components/info-page.module.css";
import { countryInText, listed, money, number, share, type Report } from "@/lib/insights";
import { LANDINGS } from "@/lib/landing";
import { ROLE_LANDINGS } from "@/lib/landing-roles";
import { SITE_NAME } from "@/lib/site";

const PATH = "/remote-work-report";

export const metadata = infoMetadata(PATH, `Remote Work Report: Who Is Hiring Now · ${SITE_NAME}`,
  "Remote hiring in numbers: how many remote jobs are open, which roles and countries they hire in, and how many hire worldwide, publish pay or suit beginners.");

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

export default function RemoteWorkReportPage() {
  return (
    <InfoPage path={PATH} name="Remote work report" title="Remote work report">
      <Suspense fallback={<ReportSkeleton />}>
        <WithReport>{(report) => <Numbers report={report} />}</WithReport>
      </Suspense>
    </InfoPage>
  );
}

function Numbers({ report: { at, days, all, roles, countries, experience } }: { report: Report }) {
  const rolePage = (id: string) => ROLE_LANDINGS.find((l) => l.category === id)?.path;
  const placePage = (code: string) => LANDINGS.find((l) => l.lang === "en" && l.countries.length === 1 && l.countries[0] === code)?.path;
  const shown = roles.filter((r) => r.jobs >= 20);
  const first = countries[0];
  return (
    <>
      <p className={styles.lead}>
        On <AsOf at={at} />, {SITE_NAME} listed {number(all.jobs)} remote jobs at {number(all.companies)} companies, all posted in the last {days} days.
        {" "}Most are in {listed(shown.slice(0, 3).map((r) => r.label.toLowerCase().replace(/\bai\b/, "AI")))}. Only {share(all.anywhere, all.jobs)} hire anywhere in the world,
        and {share(all.paid, all.jobs)} publish what they pay.
      </p>
      <dl className={styles.stats}>
        <div><dt>remote jobs open now</dt><dd>{number(all.jobs)}</dd></div>
        <div><dt>companies hiring remotely</dt><dd>{number(all.companies)}</dd></div>
        <div><dt>of jobs hire worldwide</dt><dd>{share(all.anywhere, all.jobs)}</dd></div>
        <div><dt>of jobs publish pay</dt><dd>{share(all.paid, all.jobs)}</dd></div>
        {all.pay && <div><dt>median yearly pay, US dollar jobs</dt><dd>{money(all.pay.median, all.pay.currency)}</dd></div>}
      </dl>
      <section>
        <h2>“Remote” rarely means anywhere</h2>
        <p>
          {number(all.anywhere)} of {number(all.jobs)} remote jobs have no country limit. Most of the others name the countries or regions where the company can employ people
          {first && <>, and {countryInText(first.code)} is named most often, by {share(first.jobs, all.jobs)} of jobs</>}.
          {" "}See the <Link href="/remote-jobs/anywhere">remote jobs open worldwide</Link>.
        </p>
      </section>
      <section>
        <h2>Which roles are hiring remotely</h2>
        <DataTable caption="Open remote jobs by type of work" head={["Type of work", "Remote jobs", "Companies", "Hire worldwide", "Publish pay"]}
          rows={shown.map((r) => {
            const path = rolePage(r.id);
            return { key: r.id, cells: [path ? <Link key="link" href={path}>{r.label}</Link> : r.label, number(r.jobs), number(r.companies), share(r.anywhere, r.jobs), share(r.paid, r.jobs)] };
          })} />
      </section>
      <section>
        <h2>Where companies hire remotely</h2>
        <DataTable caption="Open remote jobs that name each country. A job can name several." head={["Country", "Remote jobs", "Companies", "Publish pay"]}
          rows={countries.map((c) => {
            const path = placePage(c.code), name = countryNames.of(c.code);
            return { key: c.code, cells: [path ? <Link key="link" href={path}>{name}</Link> : name, number(c.jobs), number(c.companies), share(c.paid, c.jobs)] };
          })} />
      </section>
      {experience.stated > 0 && (
        <section>
          <h2>How much experience they ask for</h2>
          <p>
            Of the {number(experience.stated)} remote jobs that state it, {share(experience.senior, experience.stated)} ask for five years or more, {share(experience.middle, experience.stated)} for
            two to four, and {share(experience.entry, experience.stated)} for a year or less. <Link href="/jobs?workplace=remote&experience=0-1">See entry-level remote jobs</Link>.
          </p>
        </section>
      )}
      <section>
        <h2>About this report</h2>
        <p>It counts the remote jobs {SITE_NAME} lists, once each, and updates itself as jobs open and close. It covers the companies we follow, so it shows how they hire rather than every remote job there is.</p>
        <p className={styles.note}>You’re welcome to quote these figures with a link to this page.</p>
      </section>
      <nav className={styles.links} aria-label="More">
        <Link href="/remote-salaries">Compare remote salaries</Link>
        <Link href="/jobs?workplace=remote">Browse remote jobs</Link>
      </nav>
    </>
  );
}
