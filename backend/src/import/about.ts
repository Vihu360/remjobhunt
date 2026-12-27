import { prisma } from "../db.ts";
import type { Board } from "./companies.ts";
import { boardUrl, companyIdentity } from "./direct-boards.ts";
import { politePage, Refused } from "./logos.ts";
import { getJson, greenhouseJson, USER_AGENT } from "./http.ts";
import { decodeEntities, htmlToLines } from "./text.ts";

/**
 * What each company does, looked up once a company (again after a month): the introduction its
 * hiring system shows above its jobs, or else the description its own website gives search engines.
 * Kept as plain text, like job descriptions, so none of it is ever rendered as markup.
 */

const RECHECK_DAYS = 30;
/** The longest description kept. The company page shows the start and opens the rest on request. */
const MAX_CHARS = 2_400;

/** Hosts that aren't a company's own website: hiring systems, social networks, link shorteners. */
const NOT_A_WEBSITE = /(^|\.)(greenhouse\.io|greenhouse\.com|lever\.co|ashbyhq\.com|bamboohr\.com|myworkdayjobs\.com|workable\.com|smartrecruiters\.com|personio\.(de|com)|recruitee\.com|breezy\.hr|teamtailor\.com|pinpointhq\.com|oraclecloud\.com|keka\.com|zohorecruit\.(com|in|eu)|hibob\.com|applytojob\.com|paylocity\.com|ycombinator\.com|linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|tiktok\.com|glassdoor\.com|github\.com|medium\.com|google\.com|apple\.com|bit\.ly|wellfound\.com|angel\.co)$/i;
/** Hosts that serve a page's fonts, scripts and other parts rather than being linked to. */
const ASSET_HOST = /(^|\.)(googleapis\.com|gstatic\.com|googletagmanager\.com|cloudflare\.com|cloudfront\.net|jsdelivr\.net|unpkg\.com|w3\.org|schema\.org|sentry\.io|cookielaw\.org|onetrust\.com|typekit\.net|hcaptcha\.com|recaptcha\.net|amazonaws\.com)$|^(cdn|static|assets|fonts|images?)\./i;

/** A company's own website, or null for a hiring system's page, a social profile or a bad address. */
export function websiteOf(url: unknown): string | null {
  try {
    const parsed = new URL(decodeEntities(String(url ?? "")).trim());
    if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname.includes(".") || NOT_A_WEBSITE.test(parsed.hostname) || ASSET_HOST.test(parsed.hostname)) return null;
    return `${parsed.protocol}//${parsed.hostname}/`;
  } catch {
    return null;
  }
}

/** Text that only says the page lists jobs: "Job openings at Acme", "Acme Jobs", "Current openings at Acme". */
const ONLY_ABOUT_JOBS = /^(job openings|jobs|careers|current openings|open positions|open roles|work|working)\b.*\b(at|with)\b|\b(jobs|careers|job board|openings)\.?$|take a look at the current openings|apply (now|today) for|powered by/i;

/** Some sites encode their descriptions twice ("&amp;rsquo;"): decoded until nothing changes, at most twice. */
export const decodeTwice = (text: string) => {
  const once = decodeEntities(text);
  return once === text ? once : decodeEntities(once);
};

/** A page's description for search engines, if it says something about the company. */
export function metaDescription(html: string) {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const name of ["description", "og:description", "twitter:description"]) {
    const tag = tags.find((t) => new RegExp(`(?:name|property)=["']${name}["']`, "i").test(t));
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    const text = content && decodeTwice(content).replace(/\s+/g, " ").trim();
    if (text && usable(text)) return text;
  }
  return null;
}

/** Long enough to say something, and not only an invitation to look at the jobs. */
const usable = (text: string) => text.length >= 40 && !ONLY_ABOUT_JOBS.test(text);

/** HTML from a hiring system to lines, kept only if it says something. */
function linesOf(html: unknown) {
  const lines = htmlToLines(String(html ?? ""), MAX_CHARS).map(decodeEntities);
  return usable(lines.join(" ")) ? lines : null;
}

async function getText(url: string) {
  const response = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(20_000), redirect: "follow" });
  return response.ok ? response.text() : "";
}

interface Found { lines: string[] | null; website: string | null }

/** The introduction a hiring system gives, and the company's website if it names one. */
async function fromBoard({ ats, token }: Pick<Board, "ats" | "token">): Promise<Found> {
  const t = encodeURIComponent(token);
  switch (ats) {
    case "greenhouse": {
      const [board, page] = await Promise.all([
        greenhouseJson(`https://boards-api.greenhouse.io/v1/boards/${t}`).catch((error) => {
          if (/^429 /.test(String((error as Error).message))) throw new Refused(String((error as Error).message));
          return {};
        }) as Promise<{ content?: string }>,
        // Refused is passed on, so the company is looked up again later rather than saved as found nothing.
        politePage(`https://job-boards.greenhouse.io/${t}`).then((response) => (response.ok ? response.text() : ""), (error) => {
          if (error instanceof Refused) throw error;
          return "";
        }),
      ]);
      // The board's page links to the company's own site among its social profiles.
      // Links only, as markup or in the page's data: <link> tags name fonts and stylesheets.
      const links = [...page.matchAll(/<a\b[^>]*href=\\?"(https?:[^"\\]+)|"(?:href|url)\\?"\s*:\s*\\?"(https?:[^"\\]+)/g)].map((m) => websiteOf(m[1] ?? m[2]));
      return { lines: linesOf(board.content), website: links.find(Boolean) ?? null };
    }
    case "lever": {
      const page = await getText(`https://jobs.lever.co/${t}`);
      return { lines: null, website: websiteOf(page.match(/<a[^>]*href="(https?:[^"]+)"[^>]*>[^<]*Home Page/i)?.[1]) };
    }
    case "ashby": {
      const page = await getText(`https://jobs.ashbyhq.com/${t}`);
      return { lines: null, website: websiteOf(page.match(/"publicWebsite"\s*:\s*"([^"]+)"/)?.[1]) };
    }
    case "workable": {
      const account = (await getJson(`https://apply.workable.com/api/v1/accounts/${t}`)) as { description?: string; url?: string };
      return { lines: linesOf(account.description), website: websiteOf(account.url) };
    }
    case "ycombinator": {
      const page = await getText(`https://www.ycombinator.com/companies/${t}`);
      const data = page.match(/data-page="([^"]+)"/)?.[1];
      const company = data ? (JSON.parse(decodeEntities(data)) as { props?: { company?: Record<string, unknown> } }).props?.company : undefined;
      const text = [company?.long_description, company?.one_liner].map((v) => String(v ?? "").trim()).find((v) => v.length >= 40);
      return { lines: text ? linesOf(text.split(/\n+/).map((p) => `<p>${p}</p>`).join("")) : null, website: websiteOf(company?.website) };
    }
    case "website":
      return { lines: null, website: websiteOf(`https://${token.split("/")[0]}`) };
    default:
      return { lines: null, website: null };
  }
}

/**
 * The website of the company whose board this is, by the board itself. Systems that don't name it often link to it from
 * the board's page: such a link counts only when its domain has the company's name in it, as others go anywhere.
 */
export async function boardWebsite(board: Pick<Board, "ats" | "token" | "name">) {
  const named = (await fromBoard(board)).website;
  if (named) return named;
  const word = companyIdentity(board.name).split(" ").find((w) => w.length >= 3);
  if (!word) return null;
  const page = await getText(boardUrl(board));
  const links = [...page.matchAll(/<a\b[^>]*href="(https?:[^"]+)/gi)].map((m) => websiteOf(m[1]));
  return links.find((link) => link && new URL(link).hostname.replace(/[^a-z0-9]/g, "").includes(word)) ?? null;
}

/**
 * Looks up one company's description, from its board or else its website's own summary, and saves
 * it with when it was looked for, and the website when one was found on the way.
 */
export async function lookUpDescription(
  company: { id: bigint; careersUrl: string | null; websiteUrl: string | null },
  board: Pick<Board, "ats" | "token"> | undefined,
) {
  let fromSystem: Found = { lines: null, website: null };
  try {
    if (board) fromSystem = await fromBoard(board);
  } catch (error) {
    if (error instanceof Refused) return null;
  }
  const website = fromSystem.website ?? company.websiteUrl ?? websiteOf(company.careersUrl);
  let lines = fromSystem.lines;
  if (!lines && website) {
    const text = metaDescription(await getText(website).catch(() => ""));
    lines = text ? [text] : null;
  }
  await prisma.company.update({
    where: { id: company.id },
    data: { description: lines?.join("\n") ?? null, descriptionCheckedAt: new Date(), ...(website && { websiteUrl: website }) },
  });
  return lines;
}

/** Looks up descriptions for up to `limit` companies with open jobs and none yet. Returns how many were found. */
export async function fillDescriptions(limit = 300, log: (line: string) => void = () => {}) {
  const since = new Date(Date.now() - RECHECK_DAYS * 86_400_000);
  const companies = await prisma.company.findMany({
    where: {
      description: null,
      OR: [{ descriptionCheckedAt: null }, { descriptionCheckedAt: { lt: since } }],
      jobs: { some: { closedAt: null } },
    },
    select: { id: true, careersUrl: true, websiteUrl: true, boards: { where: { active: true }, select: { ats: true, token: true }, take: 1 } },
    take: limit,
  });
  let found = 0;
  const queue = [...companies];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let company = queue.shift(); company; company = queue.shift()) {
      if (await lookUpDescription(company, company.boards[0])) found++;
    }
  }));
  if (companies.length) log(`  Company descriptions: found ${found} of ${companies.length} companies looked up`);
  return found;
}
