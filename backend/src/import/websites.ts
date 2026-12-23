import { prisma } from "../db.ts";
import { shown } from "../jobs.ts";
import { websiteOf } from "./about.ts";
import { USER_AGENT } from "./http.ts";
import { logoInPage } from "./logos.ts";
import { decodeEntities } from "./text.ts";

/**
 * Companies' own websites, for those whose hiring system doesn't name one. Candidates come from
 * where the company hosts its own job pages, the domain of a hiring email it published, and its
 * board name as a domain. A candidate is kept only when its home page loads and names the company.
 * While there, the site's own icon becomes the logo of a company that has none.
 */

const RECHECK_DAYS = 30;

/** Free mail domains: an address there says nothing about the company's website. */
const FREE_MAIL = /(^|\.)(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|aol|proton|protonmail|gmx|zoho|yandex|mail)\.[a-z.]+$/i;
/** Subdomains that hold a company's jobs rather than its site: jobs.dropbox.com is dropbox.com's. */
const JOBS_SUBDOMAIN = /^(jobs|careers|career|apply|join|work|hiring|recruiting|talent)\./i;
/** A separate careers domain, not the company's site: pinterestcareers.com. */
const CAREERS_DOMAIN = /(careers?|jobs)\.[a-z]+$/i;

/** Words of a company's name that say which company it is: "Cornelis Networks, Inc." → cornelis, networks. */
const SUFFIXES = new Set(["inc", "llc", "ltd", "limited", "corp", "corporation", "co", "company", "gmbh", "ag", "sa", "bv", "plc", "pty", "the", "group", "holdings"]);
export const nameWords = (name: string) =>
  name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w && !SUFFIXES.has(w));

/** Whether a home page names the company: in its title, site name or app name. */
export function pageNamesCompany(html: string, name: string) {
  const words = nameWords(name);
  if (!words.length) return false;
  const parts = [
    html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1],
    ...[...html.matchAll(/<meta\b[^>]*(?:property|name)=["'](?:og:site_name|og:title|application-name|twitter:title)["'][^>]*>/gi)]
      .map((m) => m[0].match(/content=["']([^"']*)["']/i)?.[1]),
  ];
  const text = decodeEntities(parts.filter(Boolean).join(" ")).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const compact = text.replace(/[^a-z0-9]/g, "");
  // The whole name run together ("cornelisnetworks"), or every word of it, each at least three letters.
  return compact.includes(words.join("")) || (words.every((w) => w.length >= 3) && words.every((w) => new RegExp(`\\b${w}\\b`).test(text)));
}

/** The site's host from a job page or email host: jobs.dropbox.com → dropbox.com. Null for careers domains. */
const siteHost = (host: string) => {
  const bare = host.toLowerCase().replace(/^www\./, "").replace(JOBS_SUBDOMAIN, "");
  return bare.includes(".") && !CAREERS_DOMAIN.test(bare) ? bare : null;
};

async function homePage(host: string) {
  const response = await fetch(`https://${host}/`, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(6_000), redirect: "follow" });
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("html")) return null;
  // Redirects may land elsewhere: keep where the site really is, if that's still a company website.
  const url = websiteOf(response.url || `https://${host}/`);
  return url ? { url, html: (await response.text()).slice(0, 300_000) } : null;
}

interface Candidate { companyId: bigint; name: string; hosts: string[]; bambooToken: string | null; hasLogo: boolean }

async function findWebsite(company: Candidate) {
  for (const host of company.hosts) {
    const page = await homePage(host).catch(() => null);
    if (page && pageNamesCompany(page.html, company.name)) return page;
  }
  return null;
}

/** BambooHR's square logo for a company, from its careers site. */
async function bambooLogo(token: string) {
  const response = await fetch(`https://${encodeURIComponent(token)}.bamboohr.com/careers/company-info`, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" }, signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return null;
  const logo = ((await response.json()) as { result?: { logoUrl?: unknown } }).result?.logoUrl;
  return typeof logo === "string" && logo.startsWith("https://") ? logo : null;
}

/**
 * Finds websites for up to `limit` companies on the site without one, for at most `budgetMs`, so an
 * hourly import isn't held up: companies not reached are tried in the next run. Returns how many were found.
 */
export async function fillWebsites(limit = 200, log: (line: string) => void = () => {}, budgetMs = 5 * 60_000) {
  const deadline = Date.now() + budgetMs;
  const since = new Date(Date.now() - RECHECK_DAYS * 86_400_000);
  const companies = await prisma.company.findMany({
    where: { websiteUrl: null, OR: [{ websiteCheckedAt: null }, { websiteCheckedAt: { lt: since } }], jobs: { some: shown() } },
    select: {
      id: true, name: true, slug: true, logoUrl: true,
      boards: { where: { active: true }, select: { ats: true, token: true } },
      jobs: { where: shown(), select: { applyUrl: true }, distinct: ["applyUrl"], take: 20 },
      hiringContacts: { where: { kind: "email" }, select: { value: true } },
    },
    take: limit,
  });

  const candidates: Candidate[] = companies.map((c) => {
    const fromJobs = c.jobs.map((j) => websiteOf(j.applyUrl)).filter(Boolean).map((u) => siteHost(new URL(u!).hostname));
    const fromEmail = c.hiringContacts.map((h) => h.value.split("@")[1]).filter((d) => d && !FREE_MAIL.test(d)).map(siteHost);
    // Board names are often the company's domain name: "cornelisnetworks" → cornelisnetworks.com.
    const names = [...new Set([...c.boards.map((b) => b.token), c.slug].map((n) => n.toLowerCase().replace(/[^a-z0-9-]/g, "")).filter((n) => n.length >= 3))];
    const guesses = names.flatMap((n) => [`${n}.com`, `${n}.io`, `${n}.ai`]);
    return {
      companyId: c.id, name: c.name, hasLogo: Boolean(c.logoUrl),
      hosts: [...new Set([...fromJobs, ...fromEmail, ...guesses].filter((h): h is string => Boolean(h)))].slice(0, 6),
      bambooToken: c.boards.find((b) => b.ats === "bamboohr")?.token ?? null,
    };
  });

  let websites = 0, logos = 0, looked = 0;
  const queue = [...candidates];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let company = queue.shift(); company && Date.now() < deadline; company = queue.shift()) {
      const page = await findWebsite(company);
      let logoUrl: string | null = null;
      if (!company.hasLogo) {
        logoUrl = (company.bambooToken && await bambooLogo(company.bambooToken).catch(() => null))
          || (page && logoInPage(page.html, page.url))
          || null;
      }
      looked++;
      if (page) websites++;
      if (logoUrl) logos++;
      await prisma.company.update({
        where: { id: company.companyId },
        data: {
          websiteCheckedAt: new Date(),
          ...(page && { websiteUrl: page.url, foundersCheckedAt: null }), // A new website: look for founders again.
          ...(logoUrl && { logoUrl, logoCheckedAt: new Date() }),
        },
      });
    }
  }));
  if (looked) log(`  Websites: found ${websites} of ${looked} companies looked up, and ${logos} logos`);
  return websites;
}
