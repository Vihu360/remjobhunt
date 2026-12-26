import { prisma } from "../db.ts";
import { boardWebsite } from "./about.ts";
import { readBoard } from "./ats.ts";
import type { Board } from "./companies.ts";
import { companyIdentity } from "./direct-boards.ts";
import { USER_AGENT } from "./http.ts";

/**
 * Different companies with the same name. An import reads one board for each company name, so that a company on two
 * hiring systems isn't read twice; but there is a Vega that sells software to investors and a Vega that insures cars.
 * A second board by a name is read as another company's only when that's shown: both have a website, on different
 * domains that have the name in them, that load, don't lead to or link to each other, and the two boards don't list the same jobs. Whenever that
 * can't be told, the board stays unread, as before: a company shown twice is worse than one we miss.
 */

/** Names that are the hiring system's words, not a company's: boards by these names are never taken. */
const NO_NAME = /^(careers?|jobs?|gmbh|company|current openings|job openings|vacancies|join us|test|demo)$/;
/** Endings with two parts, where the company's own part is one further left: acme.co.uk. */
const SECOND_LEVEL = /^(co|com|org|net|ac|gov)$/;

/** The company's own part of its domain: "acme" for www.acme.co.uk, jobs.acme.com and acme.de. */
export function domainName(website: string) {
  const parts = new URL(website).hostname.toLowerCase().split(".");
  parts.pop();
  if (parts.length > 1 && SECOND_LEVEL.test(parts.at(-1)!)) parts.pop();
  return parts.at(-1) ?? "";
}

const titleKey = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Whether two boards list the same jobs: a quarter or more of the shorter one's titles are on the other. */
export function sameJobs(a: string[], b: string[]) {
  const [short, long] = [new Set(a.map(titleKey)), new Set(b.map(titleKey))].sort((x, y) => x.size - y.size);
  if (!short.size) return false;
  return [...short].filter((title) => long.has(title)).length / short.size >= 0.25;
}

/** The home page a website leads to, or null when it doesn't load. */
async function home(website: string) {
  const response = await fetch(website, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
  if (!response?.ok) return null;
  return { url: response.url || website, html: (await response.text().catch(() => "")).slice(0, 600_000).toLowerCase() };
}

export type Verdict = { is: "another"; website: string } | { is: "same" | "unknown"; why: string };

/** Whether `board` belongs to another company than the one already read by its name. */
export async function compareNamesakes(board: Board, read: { board: Board; website: string | null; titles: string[] }): Promise<Verdict> {
  if (NO_NAME.test(companyIdentity(board.name))) return { is: "unknown", why: "not a company's name" };
  const [mine, theirs] = await Promise.all([boardWebsite(board), read.website ?? boardWebsite(read.board)]);
  if (!mine || !theirs) return { is: "unknown", why: `no website for ${mine ? "the one read" : "it"}` };
  if (domainName(mine) === domainName(theirs)) return { is: "same", why: "same website" };
  // A website without the name in it may be a product's, a job site's or saved by mistake.
  const word = companyIdentity(board.name).split(" ")[0];
  if (![mine, theirs].every((url) => domainName(url).replace(/-/g, "").includes(word))) return { is: "unknown", why: "a website isn't by the company's name" };
  const [a, b] = await Promise.all([home(mine), home(theirs)]);
  if (!a || !b) return { is: "unknown", why: "a website didn't load" };
  const [nameA, nameB] = [domainName(a.url), domainName(b.url)];
  if (nameA === nameB) return { is: "same", why: "one website leads to the other" };
  const links = (html: string, website: string) => html.includes(new URL(website).hostname.replace(/^www\./, ""));
  if ([mine, a.url].some((url) => links(b.html, url)) || [theirs, b.url].some((url) => links(a.html, url))) return { is: "same", why: "the websites link to each other" };
  const jobs = await readBoard(board);
  if (sameJobs(jobs.map((job) => job.title), read.titles)) return { is: "same", why: "the same jobs" };
  return { is: "another", website: mine };
}

/** A comparison holds this long: websites and boards change hands rarely. */
const RECHECK_DAYS = 30;
const AT_ONCE = 6;

/**
 * Compares boards left unread because their company's name is taken, for at most `minutes`. Boards not reached, or whose
 * hiring system refuses us, wait for the next day. One found to be another company is read from the next import on.
 */
export async function findNamesakes(log: (line: string) => void = () => {}, minutes = 30) {
  const until = Date.now() + minutes * 60_000;
  const read = new Map<string, { id: bigint; ats: Board["ats"]; token: string; name: string; website: string | null }>();
  const active = await prisma.board.findMany({ where: { active: true }, select: { id: true, ats: true, token: true, company: { select: { name: true, slug: true, websiteUrl: true } } } });
  const reading = new Set(active.map((b) => `${b.ats}:${b.token}`));
  // The company at the plain address: its namesakes have their website in theirs.
  for (const b of active) {
    const identity = companyIdentity(b.company.name);
    if (b.company.slug === identity.replace(/ /g, "-")) read.set(identity, { id: b.id, ats: b.ats, token: b.token, name: b.company.name, website: b.company.websiteUrl });
  }
  const since = new Date(Date.now() - RECHECK_DAYS * 86_400_000);
  const queue = (await prisma.foundBoard.findMany({
    where: { wanted: { gt: 0 }, companyName: { not: null }, ownWebsite: null, OR: [{ comparedAt: null }, { comparedAt: { lt: since } }] }, orderBy: { wanted: "desc" },
  })).filter((f) => !reading.has(`${f.ats}:${f.token}`) && read.has(companyIdentity(f.companyName!)));
  const total = queue.length;
  let found = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next && Date.now() < until; next = queue.shift()) {
      const { ats, token } = next;
      const known = read.get(companyIdentity(next.companyName!))!;
      try {
        const titles = await prisma.job.findMany({ where: { boardId: known.id, closedAt: null }, select: { title: true }, distinct: ["title"] });
        const verdict = await compareNamesakes({ name: next.companyName!, ats, token }, { board: { name: known.name, ats: known.ats, token: known.token }, website: known.website, titles: titles.map((j) => j.title) });
        if (verdict.is === "another") found++;
        await prisma.foundBoard.update({ where: { ats_token: { ats, token } }, data: { comparedAt: new Date(), ...(verdict.is === "another" && { ownWebsite: verdict.website }) } });
      } catch {
        // Refused or away: not compared, so it's tried again tomorrow.
      }
    }
  }));
  if (total) log(`  Same names: ${found} of ${total - queue.length} boards belong to another company than the one we read`);
  return found;
}
