import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getNumbers } from "@/lib/cached";
import type { Report } from "@/lib/insights";
import { OPEN_GRAPH } from "@/lib/site";
import { breadcrumbLd } from "@/lib/structured-data";
import { JsonLd } from "./json-ld";
import { SiteFooter, SiteHeader } from "./site-header";
import styles from "./info-page.module.css";

export const infoMetadata = (path: string, title: string, description: string): Metadata => ({
  title, description, alternates: { canonical: path }, openGraph: { ...OPEN_GRAPH, title, description, url: path },
});

/** A page of text or numbers: the site's header and footer, a trail of links (through `parent`, when it has one), a title. */
export function InfoPage({ path, name, title, parent, children }: { path: string; name: string; title: string; parent?: [name: string, path: string]; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className={styles.page}>
        <nav aria-label="Breadcrumb" className={styles.crumbs}>
          <Link href="/">Home</Link> <span aria-hidden>›</span> {parent && <><Link href={parent[1]}>{parent[0]}</Link> <span aria-hidden>›</span> </>}<span aria-current="page">{name}</span>
        </nav>
        <h1>{title}</h1>
        {children}
        <JsonLd data={breadcrumbLd([["Home", "/"], ...(parent ? [parent] : []), [name, path]])} />
      </main>
      <SiteFooter />
    </>
  );
}

/** Today's numbers, given to `children`; a short note when they can't be read. Goes inside <Suspense>. */
export async function WithReport({ children }: { children: (report: Report) => ReactNode }) {
  const report = await getNumbers<Report>("/api/insights");
  return report?.all.jobs ? children(report) : <p className={styles.note}>The numbers didn’t load just now. Wait a moment, then reload the page.</p>;
}

const day = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const AsOf = ({ at }: { at: string }) => <time dateTime={at}>{day.format(new Date(at))}</time>;

/** A table with its heading row: the first column names the row. */
export function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <div className={styles.scroll} role="region" aria-label={caption} tabIndex={0}>
      <table>
        <caption>{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map(({ key, cells: [first, ...rest] }) => (
            <tr key={key}><th scope="row">{first}</th>{rest.map((cell, i) => <td key={head[i + 1]}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
