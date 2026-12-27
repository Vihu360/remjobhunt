"use client";

import { ArrowRight, ArrowUpRight, Banknote, Bell, Bookmark, BriefcaseBusiness, Building2, ChevronDown, Clock3, Compass, Flag, Globe2, House, LayoutGrid, Map as MapIcon, MapPin, Menu, Search, Tag, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { companyHref, filtersToHref, jobsApiPath, NO_FILTERS, type JobResults } from "@/lib/jobs";
import { PremiumButton, usePremium } from "./premium";
import { Bone } from "./skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import styles from "./site-chrome.module.css";

const shortcuts = [
  { label: "Highest-paying jobs", href: filtersToHref({ sort: "pay" }), icon: Banknote },
  { label: "Jobs open worldwide", href: filtersToHref({ anywhere: true }), icon: Globe2 },
  { label: "Posted in the last 24 hours", href: filtersToHref({ posted: "24h" }), icon: Clock3 },
  { label: "World clocks", href: "/#world-clocks", icon: Compass },
];

/** Jobs by where they are. */
const placeLinks = [
  { label: "By country", href: "/places#countries", icon: Flag },
  { label: "By city", href: "/places#cities", icon: MapPin },
  { label: "By continent", href: "/places#continents", icon: MapIcon },
  { label: "Remote, by country", href: "/places#remote", icon: House },
];

function CompanySearch({ close }: { close: () => void }) {
  const [companies, setCompanies] = useState<{ name: string; slug: string }[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch(jobsApiPath(NO_FILTERS), { signal: controller.signal });
      if (response.ok) {
        const data: JobResults = await response.json();
        const bySlug = new Map(data.jobs.map((job) => [job.companySlug, job.company]));
        setCompanies([...bySlug].slice(0, 4).map(([slug, name]) => ({ slug, name })));
      }
    }
    // Nothing to show when it fails: the search and the full list are still there.
    void load().catch(() => {}).finally(() => { if (!controller.signal.aborted) setCompanies((found) => found ?? []); });
    return () => controller.abort();
  }, []);
  return (
    <>
      <Link href="/companies" onClick={close} className={styles.browseAll}>
        <LayoutGrid size={17} aria-hidden />Browse all companies<ArrowRight size={16} aria-hidden />
      </Link>
      <form action="/companies" className={styles.companySearch}>
        <label htmlFor="nav-company">Search by company name</label>
        <div><input id="nav-company" name="q" type="search" required maxLength={100} placeholder="Company name" />
          <button aria-label="Search companies"><Search size={18} aria-hidden /></button></div>
      </form>
      {companies?.length !== 0 && <p className={styles.groupLabel}>Recently hiring</p>}
      {companies === null && <div aria-hidden>{[130, 96, 150, 112].map((w) => <div key={w} className={styles.companyBone}><Bone width={w} /></div>)}</div>}
      {companies?.map((company) => <Link key={company.slug} href={companyHref(company.slug)} onClick={close}>
        <Building2 size={16} aria-hidden />{company.name}
      </Link>)}
    </>
  );
}

/** Pricing, gone once they have premium, and the way into their account. */
function AccountLinks({ className, close }: { className?: string; close?: () => void }) {
  const { me } = usePremium();
  return (
    <>
      {!me?.premium && <Link className={className} href="/pricing" onClick={close}><Tag size={17} aria-hidden />Pricing</Link>}
      <PremiumButton className={className} source="header" view={me?.account ? "account" : "sign-in"}><UserRound size={17} aria-hidden />{me?.account ? "Account" : "Sign in"}</PremiumButton>
    </>
  );
}

export function HeaderNav() {
  const [open, setOpen] = useState<"find" | "companies" | "explore" | "mobile" | null>(null);
  const close = () => setOpen(null);
  useEffect(() => {
    const query = matchMedia("(max-width: 1270px)");
    query.addEventListener("change", close);
    return () => query.removeEventListener("change", close);
  }, []);
  return (
    <nav className={styles.nav} aria-label="Main">
      {(["find", "companies", "explore", "mobile"] as const).map((section) => {
        const Icon = section === "mobile" ? Menu : section === "find" ? BriefcaseBusiness : section === "companies" ? Building2 : Compass;
        const label = section === "mobile" ? "Menu" : section === "find" ? "Find jobs" : section === "companies" ? "Companies" : "Explore";
        return (
          <Popover key={section} open={open === section} onOpenChange={(visible) => setOpen(visible ? section : null)}>
            <PopoverTrigger asChild>
              <button className={section === "mobile" ? styles.mobileTrigger : styles.desktopLink}>
                <Icon size={17} aria-hidden />{label}{section !== "mobile" && <ChevronDown size={13} aria-hidden />}
              </button>
            </PopoverTrigger>
            <PopoverContent className={styles.panel} align={section === "mobile" ? "end" : "start"} sideOffset={9} aria-label={label}>
              {(section === "find" || section === "mobile") && (
                <>
                  <Link href="/jobs" onClick={close} className={styles.browseAll}><BriefcaseBusiness size={17} aria-hidden />All open jobs<ArrowRight size={16} aria-hidden /></Link>
                  {placeLinks.map(({ label, href, icon: ItemIcon }) => <Link key={href} href={href} onClick={close}><ItemIcon size={17} aria-hidden />{label}</Link>)}
                </>
              )}
              {section === "mobile" && <Link href="/saved" onClick={close}><Bookmark size={17} aria-hidden />Saved jobs</Link>}
              {section === "mobile" && <AccountLinks close={close} />}
              {(section === "companies" || section === "mobile") && <CompanySearch close={close} />}
              {section === "mobile" && <p className={styles.groupLabel}>Explore</p>}
              {(section === "explore" || section === "mobile") && shortcuts.map(({ label, href, icon: ItemIcon }) => (
                <Link key={href} href={href} onClick={close}><ItemIcon size={17} aria-hidden />{label}</Link>
              ))}
              {section === "mobile" && <Link href="/#alerts" onClick={close}><Bell size={17} aria-hidden />Job alerts</Link>}
            </PopoverContent>
          </Popover>
        );
      })}
      <Link className={styles.alertLink} href="/#alerts"><Bell size={17} aria-hidden />Job alerts</Link>
      <Link className={styles.desktopLink} href="/saved"><Bookmark size={17} aria-hidden />Saved jobs</Link>
      <AccountLinks className={styles.desktopLink} />
      <Link className={styles.employers} href="/#hire">For employers <ArrowUpRight size={16} aria-hidden /></Link>
    </nav>
  );
}
