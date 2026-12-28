/**
 * The landing pages by name, for the footer on every page: the browser gets these few words instead of everything
 * the pages say. lib/landing.ts, which has that, checks that both list the same pages.
 */
export const PLACE_LINKS: { path: string; label: string; lang: "en" | "fr" }[] = [
  { path: "/remote-jobs/united-states", label: "United States", lang: "en" },
  { path: "/remote-jobs/new-york", label: "New York", lang: "en" },
  { path: "/remote-jobs/canada", label: "Canada", lang: "en" },
  { path: "/remote-jobs/united-kingdom", label: "United Kingdom", lang: "en" },
  { path: "/remote-jobs/singapore", label: "Singapore", lang: "en" },
  { path: "/remote-jobs/france", label: "France", lang: "en" },
  { path: "/remote-jobs/germany", label: "Germany", lang: "en" },
  { path: "/remote-jobs/netherlands", label: "Netherlands", lang: "en" },
  { path: "/remote-jobs/europe", label: "Europe", lang: "en" },
  { path: "/remote-jobs/india", label: "India", lang: "en" },
  { path: "/remote-jobs/asia-pacific", label: "Asia-Pacific", lang: "en" },
  { path: "/remote-jobs/anywhere", label: "Anywhere", lang: "en" },
  { path: "/fr/emploi-teletravail", label: "Télétravail en France", lang: "fr" },
];

export const ROLE_LINKS: { path: string; label: string }[] = [
  { path: "/remote-jobs/engineering", label: "Software engineering" },
  { path: "/remote-jobs/data", label: "Data and AI" },
  { path: "/remote-jobs/design", label: "Design" },
  { path: "/remote-jobs/product", label: "Product" },
  { path: "/remote-jobs/marketing", label: "Marketing" },
  { path: "/remote-jobs/sales", label: "Sales" },
  { path: "/remote-jobs/support", label: "Customer support" },
  { path: "/remote-jobs/operations", label: "Operations" },
  { path: "/remote-jobs/finance", label: "Finance and legal" },
  { path: "/remote-jobs/people", label: "People and recruiting" },
  { path: "/remote-jobs/healthcare", label: "Healthcare" },
  { path: "/remote-jobs/education", label: "Education" },
  { path: "/remote-jobs/entry-level", label: "Entry level" },
  { path: "/remote-jobs/internships", label: "Internships" },
  { path: "/remote-jobs/legal", label: "Legal" },
];
