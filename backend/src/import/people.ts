import { prisma } from "../db.ts";
import { shown } from "../jobs.ts";
import { USER_AGENT } from "./http.ts";
import { decodeEntities } from "./text.ts";

/**
 * Founders and hiring contacts, only from places the company or a public reference published them:
 * - founders a company lists on its Y Combinator page;
 * - Wikidata's "founded by", when the company's official website there is the one we have;
 * - recruiting emails and phone numbers a company wrote into its own job descriptions.
 * Nothing is guessed: no made-up emails, and no search of LinkedIn.
 */

const RECHECK_DAYS = 30;
const DAY = 86_400_000;

interface FoundPerson { name: string; title?: string | null; linkedinUrl?: string | null; twitterUrl?: string | null }

const httpsUrl = (value: unknown) => {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    url.protocol = "https:";
    return url.href;
  } catch {
    return null;
  }
};

async function saveFounders(companyId: bigint, source: "ycombinator" | "wikidata", sourceUrl: string, people: FoundPerson[]) {
  const unique = [...new Map(people.filter((p) => p.name.trim()).map((p) => [p.name.trim(), p])).values()];
  await prisma.$transaction([
    prisma.founder.deleteMany({ where: { companyId } }),
    prisma.founder.createMany({
      data: unique.map((p, position) => ({
        companyId, source, sourceUrl, position, name: p.name.trim().slice(0, 120), title: p.title?.trim().slice(0, 120) || null,
        linkedinUrl: httpsUrl(p.linkedinUrl), twitterUrl: httpsUrl(p.twitterUrl),
      })),
    }),
  ]);
}

// Y Combinator -------------------------------------------------------------------------------

/** The founders on a YC company page: its page data holds them as props.company.founders. */
export function foundersInYcPage(html: string): FoundPerson[] {
  const data = html.match(/data-page="([^"]*)"/)?.[1];
  if (!data) return [];
  try {
    const list = JSON.parse(decodeEntities(data))?.props?.company?.founders;
    if (!Array.isArray(list)) return [];
    return list
      .filter((f) => typeof f?.full_name === "string")
      .map((f) => ({ name: f.full_name, title: f.title, linkedinUrl: f.linkedin_url, twitterUrl: f.twitter_url }));
  } catch {
    return [];
  }
}

async function ycFounders(token: string) {
  const url = `https://www.ycombinator.com/companies/${encodeURIComponent(token)}`;
  const response = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`YC page answered ${response.status}`);
  return { url, people: foundersInYcPage(await response.text()) };
}

// Wikidata -------------------------------------------------------------------------------------

const WIKIDATA_AGENT = `${USER_AGENT} (remote job board; looks up company founders)`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

/** The ways Wikidata writes an official website for a host: with or without www, https or http, slash or not. */
const siteForms = (host: string) =>
  ["https", "http"].flatMap((scheme) => [host, `www.${host}`].flatMap((h) => [`${scheme}://${h}`, `${scheme}://${h}/`]));

interface WikidataRow { site: { value: string }; item: { value: string }; founder: { value: string }; founderLabel?: { value: string }; linkedin?: { value: string }; twitter?: { value: string } }

/** Founders (people only) of the Wikidata items whose official website is one of `hosts`, by host. */
async function wikidataFounders(hosts: string[]) {
  const values = hosts.flatMap(siteForms).map((u) => `<${u}>`).join(" ");
  const query = `SELECT ?site ?item ?founder ?founderLabel ?linkedin ?twitter WHERE {
    VALUES ?site { ${values} }
    ?item wdt:P856 ?site; wdt:P112 ?founder.
    ?founder wdt:P31 wd:Q5.
    OPTIONAL { ?founder wdt:P6634 ?linkedin }
    OPTIONAL { ?founder wdt:P2002 ?twitter }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  }`;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch("https://query.wikidata.org/sparql", {
      method: "POST",
      headers: { "user-agent": WIKIDATA_AGENT, accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ query }),
      signal: AbortSignal.timeout(60_000),
    });
    if (response.ok) {
      const rows: WikidataRow[] = (await response.json()).results.bindings;
      const byHost = new Map<string, { item: string; people: Map<string, FoundPerson> }>();
      for (const row of rows) {
        const host = hostOf(row.site.value);
        const name = row.founderLabel?.value;
        // A label that is only the item id means Wikidata has no English name for the person.
        if (!host || !name || /^Q\d+$/.test(name)) continue;
        const entry = byHost.get(host) ?? { item: row.item.value, people: new Map() };
        const person = entry.people.get(name) ?? { name };
        if (row.linkedin) person.linkedinUrl = `https://www.linkedin.com/in/${encodeURIComponent(row.linkedin.value)}`;
        if (row.twitter) person.twitterUrl = `https://x.com/${encodeURIComponent(row.twitter.value)}`;
        entry.people.set(name, person);
        byHost.set(host, entry);
      }
      return byHost;
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      await sleep(Number(response.headers.get("retry-after") ?? 10) * 1000);
      continue;
    }
    throw new Error(`Wikidata answered ${response.status}`);
  }
}

// Founders, for companies not looked up in the last month ----------------------------------------------

/** Looks up founders for up to `limit` companies with open jobs. Returns how many companies got founders. */
export async function fillFounders(limit = 400, log: (line: string) => void = () => {}) {
  const since = new Date(Date.now() - RECHECK_DAYS * DAY);
  const companies = await prisma.company.findMany({
    where: { OR: [{ foundersCheckedAt: null }, { foundersCheckedAt: { lt: since } }], jobs: { some: shown() } },
    select: { id: true, websiteUrl: true, boards: { where: { active: true, ats: "ycombinator" }, select: { token: true }, take: 1 } },
    take: limit,
  });
  const checked = (id: bigint) => prisma.company.update({ where: { id }, data: { foundersCheckedAt: new Date() } });
  let found = 0;

  // YC companies: their own page, four at a time.
  const yc = companies.filter((c) => c.boards.length);
  const queue = [...yc];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let company = queue.shift(); company; company = queue.shift()) {
      try {
        const { url, people } = await ycFounders(company.boards[0].token);
        if (people.length) {
          await saveFounders(company.id, "ycombinator", url, people);
          found++;
        }
        await checked(company.id);
      } catch {
        // Tried again with the next import.
      }
    }
  }));

  // Everyone else with a website: Wikidata, 40 companies a query, a second apart.
  const others = companies.filter((c) => !c.boards.length);
  const withSite = others.flatMap((c) => {
    const host = c.websiteUrl ? hostOf(c.websiteUrl) : null;
    return host ? [{ ...c, host }] : [];
  });
  for (let i = 0; i < withSite.length; i += 40) {
    const batch = withSite.slice(i, i + 40);
    try {
      const byHost = await wikidataFounders([...new Set(batch.map((c) => c.host))]);
      for (const company of batch) {
        const match = byHost.get(company.host);
        if (match?.people.size) {
          await saveFounders(company.id, "wikidata", match.item, [...match.people.values()]);
          found++;
        }
        await checked(company.id);
      }
    } catch (error) {
      log(`  Founders: Wikidata failed (${String((error as Error).message ?? error)}); tried again next import`);
      break;
    }
    await sleep(1000);
  }
  // Without a website there's nothing to match safely; check again in a month.
  const noSite = others.filter((c) => !withSite.some((w) => w.id === c.id));
  if (noSite.length) await prisma.company.updateMany({ where: { id: { in: noSite.map((c) => c.id) } }, data: { foundersCheckedAt: new Date() } });

  if (companies.length) log(`  Founders: found for ${found} of ${companies.length} companies looked up`);
  return found;
}

// Hiring contacts, from the companies' own job descriptions --------------------------------------------

const TEAM_INBOX = /^(careers?|jobs|hr|talent|recruiting|recruitment|hiring)@/i;

/** Recruiting emails and phone numbers a job description invites candidates to use, with their sentence. */
export function contactsInDescription(description: string) {
  const found: { kind: "email" | "phone"; value: string; context: string }[] = [];
  for (const sentence of description.split(/\n|(?<=[.!?])\s+/)) {
    if (/accommodat|disabilit|fraud|scam|privacy|do not|don't/i.test(sentence)) continue;
    const context = sentence.trim().slice(0, 400);
    // A number only when the employer explicitly invites a recruiting call.
    if (/\b(recruit(?:er|ing|ment)|hiring|human resources|HR|talent acquisition)\b/i.test(sentence)) {
      const phone = sentence.match(/\b(?:call|phone|telephone)\b[^.!?\d]{0,60}?(\+?\d[\d ().-]{6,}\d)/i)?.[1];
      if (phone && /^\+?\d{7,15}$/.test(phone.replace(/[ ().-]/g, ""))) found.push({ kind: "phone", value: phone, context });
    }
    if (!/\b(contact|email|reach out|send)\b/i.test(sentence)) continue;
    for (const [email] of sentence.matchAll(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi)) {
      if (TEAM_INBOX.test(email) || /\b(recruiter|hiring manager|send your (resume|CV|application))\b/i.test(sentence)) {
        found.push({ kind: "email", value: email.toLowerCase(), context });
      }
    }
  }
  return found;
}

/** Rebuilds the hiring contacts from the jobs the site shows. Returns how many companies have one. */
export async function fillHiringContacts(log: (line: string) => void = () => {}) {
  const jobs = await prisma.job.findMany({ where: shown(), select: { id: true, companyId: true, description: true }, orderBy: { postedAt: "desc" } });
  const rows = new Map<string, { companyId: bigint; jobId: bigint; kind: "email" | "phone"; value: string; context: string }>();
  for (const job of jobs) {
    for (const contact of contactsInDescription(job.description)) {
      const key = `${job.companyId}:${contact.value}`;
      if (!rows.has(key)) rows.set(key, { companyId: job.companyId, jobId: job.id, ...contact });
    }
  }
  await prisma.$transaction([prisma.hiringContact.deleteMany({}), prisma.hiringContact.createMany({ data: [...rows.values()] })]);
  const companies = new Set([...rows.values()].map((r) => r.companyId)).size;
  log(`  Hiring contacts: ${rows.size} from ${companies} companies’ job descriptions`);
  return companies;
}
