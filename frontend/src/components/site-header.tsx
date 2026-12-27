"use client";

// Rendered on the server like the rest of a page. Client components so that each page's data names them, instead of
// repeating every link in them.
import Link from "next/link";
import { PLACE_LINKS, ROLE_LINKS } from "@/lib/landing-links";
import { SITE_NAME_PARTS } from "@/lib/site";
import { HeaderNav } from "./header-nav";
import styles from "./site-chrome.module.css";

/** The name, with "Hunt" in its own colour. */
function SiteName() {
  const [first, second] = SITE_NAME_PARTS;
  return <span className={styles.name}>{first}<b>{second}</b></span>;
}

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.logo}>
        <svg viewBox="0 0 36 36" width="31" height="31" aria-hidden="true">
          <rect width="36" height="36" rx="8" fill="#203d2b" />
          <path d="M5 25 15 10l4 6 4-8 9 17H5Z" fill="#d2eca9" />
          <path d="m12 25 8-9 5 9" fill="#85ae79" />
        </svg>
        <SiteName />
      </Link>
      <HeaderNav />
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p>© 2026 <SiteName />. Copying our data is prohibited.</p>
      <nav aria-label="Footer">
        <Link href="/jobs">Find jobs</Link>
        <Link href="/places">Jobs by place</Link>
        <Link href="/companies">Companies</Link>
        <Link href="/remote-salaries">Salaries</Link>
        <Link href="/remote-work-report">Remote work report</Link>
        <Link href="/blogs">Blog</Link>
        <Link href="/pricing">Pricing</Link>
        <Link href="/about">About</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/saved">Saved jobs</Link>
        <Link href="/#alerts">Job alerts</Link>
        <Link href="/#hire">Post a job</Link>
      </nav>
      {/* Every page links to each market's and type of work's page: how search engines find them and see what matters. */}
      <nav aria-label="Remote jobs by place" className={styles.places}>
        <span>Remote jobs in</span>
        {PLACE_LINKS.map((l) => <Link key={l.path} href={l.path} hrefLang={l.lang} lang={l.lang}>{l.label}</Link>)}
      </nav>
      <nav aria-label="Remote jobs by type of work" className={styles.places}>
        <span>Remote jobs by type</span>
        {ROLE_LINKS.map((l) => <Link key={l.path} href={l.path}>{l.label}</Link>)}
      </nav>
    </footer>
  );
}
