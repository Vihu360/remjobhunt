import { teamtailorHost, zohoHost } from "./readers.ts";
import { prisma } from "../db.ts";
import type { Board } from "./companies.ts";
import { getJson, USER_AGENT } from "./http.ts";
import { decodeEntities } from "./text.ts";

/**
 * Companies' logos, looked up once a company (again after a month) from its board: the logo a
 * hiring system shows on the company's careers page. Only https images are kept; without one the
 * site shows the company's initial.
 */

const RECHECK_DAYS = 30;

const absolute = (src: string, page: string) => {
  try {
    const url = new URL(decodeEntities(src), page);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

/** Pictures on a careers page that are the hiring system's own mark, or a parked website's. The first list of them is in the borrowed_logos migration. */
const BORROWED = /^https:\/\/(?:assets\.cdn\.personio\.de\/build|www\.ycombinator\.com\/images|assets-cdn\.breezy\.hr\/favicon|cdn\.ashbyprd\.com\/cdn_assets|av-www\.smartrecruiters\.com\/sr-logo|jobs\.lever\.co\/img|recruitee\.com\/hubfs|forsale\.spaceship-cdn\.com|img\d\.wsimg\.com\/(?:isteam\/ip\/static|ux-assets))|\/glassdoor_logo/;

/** The logo on a careers page: a logo field in its data, an image marked as the logo, or its app icon. */
export function logoInPage(html: string, page: string, { shareImage = false } = {}) {
  const candidates = [
    html.match(/"(?:logoSquareImageUrl|companyLogoUrl|logo_url|logoUrl)"\s*:\s*"(https:[^"]+)"/)?.[1]?.replace(/\\u002F/g, "/"),
    html.match(/<img[^>]+(?:class|alt|id)="[^"]*logo[^"]*"[^>]*\ssrc="([^"]+)"/i)?.[1],
    html.match(/<img\b[^>]*\ssrc="([^"]+)"[^>]*\s(?:class|alt|id)="[^"]*logo[^"]*"/i)?.[1],
    html.match(/<link[^>]+rel="apple-touch-icon[^"]*"[^>]+href="([^"]+)"/i)?.[1],
    // A share image is usually a banner, so only where the system uses the logo for it.
    shareImage ? html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1] : undefined,
  ];
  for (const src of candidates) {
    const url = src && absolute(src, page);
    if (url && !BORROWED.test(url)) return url;
  }
  return null;
}

/** A host's refusal (403, 429) or failure (5xx): not an answer, so not saved as "no logo". */
export class Refused extends Error {}

/** Careers pages load at most one a second from each host; a host that refuses us is left alone for an hour. */
let pageGapMs = 1000;
/** For long runs: waits longer between pages from the same host. */
export const setPageGap = (ms: number) => { pageGapMs = ms; };
const REST_MS = 3_600_000;
const nextTurn = new Map<string, number>();
const restingUntil = new Map<string, number>();

/** A careers page, loaded politely: see pageGapMs. Throws Refused when the host refuses or fails. */
export async function politePage(url: string) {
  const host = new URL(url).hostname;
  if ((restingUntil.get(host) ?? 0) > Date.now()) throw new Refused(`${host} refused us lately`);
  const turn = Math.max(Date.now(), nextTurn.get(host) ?? 0);
  nextTurn.set(host, turn + pageGapMs);
  if (turn > Date.now()) await new Promise((resolve) => setTimeout(resolve, turn - Date.now()));
  const response = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  if (response.status === 403 || response.status === 429) {
    restingUntil.set(host, Date.now() + REST_MS);
    throw new Refused(`${response.status} from ${host}`);
  }
  if (response.status >= 500) throw new Refused(`${response.status} from ${host}`);
  return response;
}

async function pageLogo(url: string, options?: { shareImage?: boolean }) {
  const response = await politePage(url);
  return response.ok ? logoInPage(await response.text(), response.url || url, options) : null;
}

/** The website's own icon, for companies whose board has no logo but names their website. */
const siteIcon = (website: unknown) => {
  try {
    const host = new URL(String(website)).hostname;
    return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128` : null;
  } catch {
    return null;
  }
};

async function boardLogo({ ats, token }: Pick<Board, "ats" | "token">): Promise<string | null> {
  const t = encodeURIComponent(token);
  switch (ats) {
    case "greenhouse": return pageLogo(`https://job-boards.greenhouse.io/${t}`);
    case "lever": return pageLogo(`https://jobs.lever.co/${t}`);
    case "ashby": return pageLogo(`https://jobs.ashbyhq.com/${t}`);
    case "bamboohr": return pageLogo(`https://${t}.bamboohr.com/careers`, { shareImage: true });
    case "personio": return pageLogo(`https://${t}.jobs.personio.de/`);
    case "recruitee": return pageLogo(`https://${t}.recruitee.com/`);
    case "breezy": return pageLogo(`https://${t}.breezy.hr/`);
    case "smartrecruiters": return pageLogo(`https://jobs.smartrecruiters.com/${t}`);
    case "teamtailor": return pageLogo(`${teamtailorHost(token)}/`);
    case "pinpoint": return pageLogo(`https://${t}.pinpointhq.com/`);
    case "jazzhr": return pageLogo(`https://${t}.applytojob.com/apply`, { shareImage: true });
    case "paylocity": return pageLogo(`https://recruiting.paylocity.com/recruiting/jobs/All/${t}`);
    case "zoho": return pageLogo(`${zohoHost(token)}/jobs/Careers`, { shareImage: true });
    case "oracle": {
      const [host, site] = token.split("/");
      return pageLogo(`https://${host}.oraclecloud.com/hcmUI/CandidateExperience/en/sites/${site}`, { shareImage: true });
    }
    case "workday": {
      const [host, site] = token.split("/");
      return pageLogo(`https://${host}.myworkdayjobs.com/${site}`);
    }
    case "workable": {
      const account = (await getJson(`https://apply.workable.com/api/v1/accounts/${t}`)) as { logo?: string | null; url?: string };
      return (account.logo && absolute(account.logo, "https://apply.workable.com/")) || siteIcon(account.url);
    }
    case "ycombinator": return pageLogo(`https://www.ycombinator.com/companies/${t}`);
    case "website": return pageLogo(`https://${token}`);
    default: return null;
  }
}

/** Looks up one company's logo from its board and saves it, with when it was looked for. */
export async function lookUpLogo(companyId: bigint, board: Pick<Board, "ats" | "token"> | undefined) {
  let logoUrl: string | null = null;
  try {
    logoUrl = board ? await boardLogo(board) : null;
  } catch (error) {
    // Refused: looked up again later. Any other failure counts as no logo, until the month's recheck.
    if (error instanceof Refused) return null;
  }
  await prisma.company.update({ where: { id: companyId }, data: { logoUrl, logoCheckedAt: new Date() } });
  return logoUrl;
}

/** Looks up logos for up to `limit` companies with open jobs and none yet. Returns how many were found. */
export async function fillLogos(limit = 400, log: (line: string) => void = () => {}) {
  const since = new Date(Date.now() - RECHECK_DAYS * 86_400_000);
  const companies = await prisma.company.findMany({
    where: {
      logoUrl: null,
      OR: [{ logoCheckedAt: null }, { logoCheckedAt: { lt: since } }],
      jobs: { some: { closedAt: null } },
    },
    select: { id: true, boards: { where: { active: true }, select: { ats: true, token: true }, take: 1 } },
    take: limit,
  });
  let found = 0;
  const queue = [...companies];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let company = queue.shift(); company; company = queue.shift()) {
      if (await lookUpLogo(company.id, company.boards[0])) found++;
    }
  }));
  if (companies.length) log(`  Logos: found ${found} of ${companies.length} companies looked up`);
  return found;
}
