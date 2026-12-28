import { request as httpsRequest } from "node:https";
import type { Workplace } from "../jobs.ts";
import type { BoardJob, KnownJobs } from "./ats.ts";
import type { Ats, Only } from "./companies.ts";
import { LongWait, clip, getJson, httpsOnly, pastShowing, postedDate, READ_DAYS, salary, USER_AGENT, workplaceOf } from "./http.ts";
import { decodeEntities, guessCategory, htmlToLines } from "./text.ts";
import { parsePay } from "./wellfound.ts";

/**
 * Readers for Workday, Workable, SmartRecruiters, Personio, Recruitee, Breezy, Rippling, Gem,
 * Teamtailor, Pinpoint, Oracle, Keka, Zoho Recruit, HiBob, JazzHR and Paylocity. Each reads a
 * company's public careers data, keeps the date the board gives (a job without one is dropped),
 * and links to the job's page on the company's board. Boards that list newest first are read
 * only back to READ_DAYS; a job's details are asked for only when no earlier import saved them.
 */

type Base = { company: string; source: Ats };
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const country = (code: unknown) => {
  if (typeof code !== "string" || !/^[a-z]{2}$/i.test(code)) return typeof code === "string" ? code : "";
  try {
    return countryNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};
const place = (...parts: unknown[]) => [...new Set(parts.map((p) => String(p ?? "").trim()).filter(Boolean))].join(", ");
const daysAgo = (iso: string) => (Date.now() - Date.parse(iso)) / 86_400_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * New jobs whose details one read of a board asks for, newest first; the next imports get the rest.
 * Without it a company posting thousands of jobs would hold up the hourly import.
 */
export const NEW_PER_READ = 100;
/** The jobs to read now: all the ones saved before, and the newest NEW_PER_READ others. Exported for tests. */
export function dueNow<T>(listed: T[], isSaved: (item: T) => boolean, limit = NEW_PER_READ) {
  let left = limit;
  return listed.filter((item) => isSaved(item) || left-- > 0);
}

/** Runs `task` on each item, `workers` at a time. */
async function each<T>(items: T[], workers: number, task: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await task(item);
  }));
}

/**
 * Whether a saved job needs its text read again: jobs too old to show are remembered without it, and some
 * systems give a job a new date when it's posted again.
 */
export const textMissing = (saved: { description: string[] }, postedAt: string) => !saved.description.length && !pastShowing(postedAt);

async function getText(url: string) {
  const response = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${url}`);
  return response.text();
}

/** The schema.org JobPosting a careers page carries for search engines, if any. */
export function jobPostingLd(html: string): Record<string, any> | null {
  for (const [, json] of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(json);
      const found = [data, ...(Array.isArray(data) ? data : []), ...(data?.["@graph"] ?? [])].find((d) => d?.["@type"] === "JobPosting");
      if (found) return found;
    } catch {
      // Not valid JSON: try the next block.
    }
  }
  return null;
}

// Workday ------------------------------------------------------------------------------------

/** "Posted Today", "Posted Yesterday", "Posted 3 Days Ago", "Posted 30+ Days Ago": days since posting. */
export function workdayAge(text: unknown) {
  const value = String(text ?? "").toLowerCase();
  if (value.includes("today")) return 0;
  if (value.includes("yesterday")) return 1;
  const days = value.match(/(\d+)\+?\s*day/);
  return days ? Number(days[1]) + (value.includes("+") ? 1 : 0) : Infinity;
}

/**
 * Every Workday request goes through here. Workday counts requests across all the companies on one of
 * its servers (wd1, wd3, wd5…) and refuses everyone's (429) after a burst, so each server gets one
 * request at a time, spaced out. A refusal is often a passing one, so it's asked once more after a pause; refused
 * again, it rests, and until then its boards fail fast and keep their jobs.
 */
const WORKDAY_GAP_MS = 800;
const WORKDAY_RETRY_MS = 10_000;
const WORKDAY_REST_MS = 3 * 60_000;

/** One request to Workday through Node's plain HTTPS client: most of its servers refuse the built-in fetch outright, however rarely they're asked. */
function askWorkday(url: string, body?: unknown) {
  const data = body === undefined ? undefined : JSON.stringify(body);
  return new Promise<{ status: number; reason: string; type: string; text: string }>((resolve, reject) => {
    const request = httpsRequest(url, {
      method: data === undefined ? "GET" : "POST", signal: AbortSignal.timeout(30_000),
      headers: { "user-agent": USER_AGENT, accept: "application/json", ...(data !== undefined && { "content-type": "application/json", "content-length": Buffer.byteLength(data) }) },
    }, (response) => {
      const parts: Buffer[] = [];
      response.on("data", (part: Buffer) => parts.push(part));
      response.on("error", reject);
      response.on("end", () => resolve({
        status: response.statusCode ?? 0, reason: response.statusMessage ?? "",
        type: String(response.headers["content-type"] ?? ""), text: Buffer.concat(parts).toString("utf8"),
      }));
    });
    request.on("error", reject);
    request.end(data);
  });
}

const workdayServers = new Map<string, { turn: Promise<unknown>; restingUntil: number }>();
export async function workdayJson(url: string, body?: unknown) {
  const name = new URL(url).hostname.split(".")[1];
  const server = workdayServers.get(name) ?? { turn: Promise.resolve(), restingUntil: 0 };
  workdayServers.set(name, server);
  const request = server.turn.then(async () => {
    if (Date.now() < server.restingUntil) throw new Error(`429 ${name} is resting, not asked: ${url}`);
    let response = await askWorkday(url, body);
    if (response.status === 429) {
      await sleep(WORKDAY_RETRY_MS);
      response = await askWorkday(url, body);
    }
    if (response.status === 429) server.restingUntil = Date.now() + WORKDAY_REST_MS;
    if (response.status < 200 || response.status > 299) throw new Error(`${response.status} ${response.reason} from ${url}`);
    if (!response.type.includes("json")) throw new Error(`200 Not a job board: ${url}`);
    return JSON.parse(response.text) as unknown;
  });
  server.turn = request.catch(() => {}).then(() => sleep(WORKDAY_GAP_MS));
  return request;
}

/** Every choice in a Workday board's search filters, however deep. */
function facetValues(facets: any[]) {
  const values: { param: string; name: string; id: string }[] = [];
  const walk = (list: any[], param: string) => {
    for (const v of list) {
      if (v.values) walk(v.values, v.facetParameter ?? param);
      else if (v.id) values.push({ param, name: String(v.descriptor ?? ""), id: v.id });
    }
  };
  walk(facets, "");
  return values;
}

/** Words for remote or hybrid work in a filter, a location or a title: "Remote - US", "Home Office", "Virtual". */
const AWAY = /\b(remote|hybrid|virtual|telework|telecommute|home[- ]?based|home office|work[- ](from|at)[- ]home|anywhere)\b/i;
const NOT_AWAY = /\b(not|non|no)[- ]+(remote|hybrid)\b/i;
/**
 * The search filter that keeps a Workday board's remote and hybrid jobs: its own remote filter when it
 * has one, otherwise the locations named so. Null when it has neither. Exported for tests.
 */
export function workdayAway(facets: any[]): Record<string, string[]> | null {
  const values = facetValues(facets);
  const own = values.filter((v) => /remote/i.test(v.param));
  const away = (own.length ? own.filter((v) => workdayPlace(v.name) !== "onsite" && workdayPlace(v.name)) : values.filter((v) => /location/i.test(v.param) && AWAY.test(v.name)));
  return away.length ? { [away[0].param]: away.filter((v) => v.param === away[0].param).map((v) => v.id) } : null;
}

const IN_INDIA = /\b(india|bangalore|bengaluru|hyderabad|mumbai|pune|chennai|gurgaon|gurugram|noida|delhi|kolkata|ahmedabad|kochi|coimbatore|jaipur)\b/i;
/**
 * The search filter that keeps a Workday board's jobs in India: its country filter when it has one,
 * otherwise every Indian place in its location filter. Null when it has no jobs there. Exported for tests.
 */
export function workdayIndia(facets: any[]): Record<string, string[]> | null {
  const places = facetValues(facets).filter((v) => /location|country/i.test(v.param));
  const country = places.find((v) => /^india$/i.test(v.name.trim()));
  if (country) return { [country.param]: [country.id] };
  const cities = places.filter((v) => IN_INDIA.test(v.name));
  return cities.length ? { [cities[0].param]: cities.filter((v) => v.param === cities[0].param).map((v) => v.id) } : null;
}

/** New jobs asked for in one read of a Workday board: fewer than elsewhere, as its requests are spaced out. */
const WORKDAY_NEW_PER_READ = 25;

/** A Workday board's token: "tenant.wdN/site", as in https://tenant.wdN.myworkdayjobs.com/site. */
export function workdayParts(token: string) {
  const [host, site] = token.split("/");
  return { host: `https://${host}.myworkdayjobs.com`, tenant: host.split(".")[0], site };
}

/** A company's own words for where a job is done, as "Fully Remote" or "Partially Remote". Null when they don't say. Exported for tests. */
export function workdayPlace(label: unknown): Workplace | null {
  const text = String(label ?? "");
  if (NOT_AWAY.test(text)) return "onsite";
  if (/hybrid|flexible|partial|partly|occasional|eligible|optional/i.test(text)) return "hybrid";
  if (AWAY.test(text)) return "remote";
  return /\bon-?\s?site\b|\bin[- ](office|person)\b/i.test(text) ? "onsite" : null;
}

async function readWorkday(token: string, base: Base, known?: KnownJobs, only?: Only): Promise<BoardJob[]> {
  const { host, tenant, site } = workdayParts(token);
  const api = `${host}/wday/cxs/${tenant}/${site}`;
  // Newest first: stop at the first job older than READ_DAYS. At most 50 pages (1,000 jobs).
  const listed: { externalPath: string; title: string; remoteType?: string }[] = [];
  let appliedFacets: Record<string, string[]> = {};
  if (only) {
    const { facets } = (await workdayJson(`${api}/jobs`, { appliedFacets: {}, limit: 1, offset: 0, searchText: "" })) as { facets?: any[] };
    const filter = only === "IN" ? workdayIndia(facets ?? []) : workdayAway(facets ?? []);
    if (!filter) return [];
    appliedFacets = filter;
  }
  for (let offset = 0; offset < 1000; offset += 20) {
    const page = (await workdayJson(`${api}/jobs`, { appliedFacets, limit: 20, offset, searchText: "" })) as { jobPostings?: any[] };
    const posts = page.jobPostings ?? [];
    const fresh = posts.filter((post) => workdayAge(post.postedOn) <= READ_DAYS && typeof post.externalPath === "string");
    listed.push(...fresh);
    if (posts.length < 20 || fresh.length < posts.length) break;
  }

  const jobs: BoardJob[] = [];
  // A job whose details fail is read next time; after a refusal the rest wait for the next import.
  let refused = 0;
  const due = dueNow(listed, (post) => known?.has(post.externalPath.split("/").pop()!) ?? false, WORKDAY_NEW_PER_READ);
  await each(due, 2, async (post) => {
    const id = post.externalPath.split("/").pop()!;
    const saved = known?.get(id);
    const title = decodeEntities(String(post.title ?? "")).trim();
    if (!title) return;
    if (saved) {
      const { remote, workplace } = workplaceOf(workdayPlace(post.remoteType), saved.hiresIn);
      jobs.push({ ...base, id: `workday-${encodeURIComponent(token)}-${id}`, title, remote, workplace, category: guessCategory(title, ""), type: null,
        applyUrl: `${host}/${site}${post.externalPath}`, teamZone: null, coreHours: null, ...saved });
      return;
    }
    if (refused) return;
    const info = await workdayJson(`${api}${post.externalPath}`)
      .then((d) => (d as { jobPostingInfo?: any }).jobPostingInfo)
      .catch((error) => { if (/^429 /.test(String(error.message))) refused++; return null; });
    if (!info || info.posted === false || info.canApply === false) return;
    const postedAt = postedDate(info.startDate);
    if (!postedAt) return;
    const where = [info.location, ...(info.additionalLocations ?? [])].filter(Boolean).join("; ");
    const { remote, workplace } = workplaceOf(workdayPlace(info.remoteType) ?? (only === "remote" ? workdayPlace(where) : null), where);
    // Said in the location too: it's what later imports have to go by when the list doesn't say.
    const at = place(where, info.country?.descriptor);
    const word = remote ? "Remote" : workplace === "hybrid" ? "Hybrid" : "";
    jobs.push({
      ...base, id: `workday-${encodeURIComponent(token)}-${id}`, title, remote, workplace,
      category: guessCategory(title, String(info.jobFamily ?? "")), type: info.timeType ?? null,
      hiresIn: clip((word && !at.toLowerCase().includes(word.toLowerCase()) ? place(word, at) : at) || "On-site"),
      applyUrl: httpsOnly(info.externalUrl) ?? `${host}/${site}${post.externalPath}`,
      salary: null, postedAt, teamZone: null, coreHours: null, description: htmlToLines(String(info.jobDescription ?? "")),
    });
  });
  return jobs;
}

/** The company's name from its Workday careers page ("CAREERS AT NVIDIA" → "NVIDIA"). */
export async function workdayName(token: string) {
  const { host, tenant, site } = workdayParts(token);
  const html = await getText(`${host}/${site}`).catch(() => "");
  const title = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i)?.[1];
  const name = title ? decodeEntities(title).replace(/^\s*(careers|jobs)\s+(at|@|with)\s+/i, "").replace(/\s+(careers|jobs)\s*$/i, "").trim() : "";
  return name || tenant;
}

// Workable -----------------------------------------------------------------------------------

const WORKABLE_PLACE: Record<string, Workplace> = { remote: "remote", hybrid: "hybrid", on_site: "onsite" };

/** Workable limits its newer API by the day, for all companies at once: when it says to wait, it isn't asked until then. */
let workableRestsUntil = 0;

/**
 * Workable's careers data is behind Cloudflare, which refuses an address (429) that asks too much.
 * Measured from our server: about 145 boards at once after a quiet 15 minutes, then some 7 a minute.
 * So all of Workable gets one request at a time: quickly until the first refusal, then, after a rest,
 * slowly until it has been left alone for a while. A refused request is tried again after the rest.
 */
const WORKABLE = { gapMs: 1_000, slowGapMs: 10_000, restMs: 30_000, quietMs: 10 * 60_000 };
let workableTurn: Promise<unknown> = Promise.resolve();
let workableSlow = false;
let workableAskedAt = 0;
export function workableJson(url: string, body?: unknown, { gapMs, slowGapMs, restMs, quietMs } = WORKABLE): Promise<unknown> {
  const request = workableTurn.then(async () => {
    if (Date.now() - workableAskedAt > quietMs) workableSlow = false;
    for (let attempt = 1; ; attempt++) {
      workableAskedAt = Date.now();
      const response = await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        headers: { "user-agent": USER_AGENT, accept: "application/json", ...(body !== undefined && { "content-type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000),
      });
      if (response.status === 429) {
        // The newer API's own allowance: it says for how long, and the rest of Workable still answers.
        const seconds = Number(response.headers.get("retry-after"));
        if (seconds > 60) throw new LongWait(url, seconds);
        workableSlow = true;
        if (attempt < 3) {
          await sleep(restMs * attempt);
          continue;
        }
      }
      if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${url}`);
      if (!response.headers.get("content-type")?.includes("json")) throw new Error(`200 Not a job board: ${url}`);
      return (await response.json()) as unknown;
    }
  });
  workableTurn = request.catch(() => {}).then(() => sleep(workableSlow ? slowGapMs : gapMs));
  return request;
}

async function readWorkable(token: string, base: Base): Promise<BoardJob[]> {
  const account = encodeURIComponent(token);
  const data = (await workableJson(`https://apply.workable.com/api/v1/widget/accounts/${account}?details=true`)) as { name?: string; jobs?: any[] };
  // The newer API says remote, hybrid or on-site; the widget only says remote or not.
  const workplaces = new Map<string, Workplace>();
  if (Date.now() >= workableRestsUntil) try {
    let next: string | undefined;
    do {
      const page = (await workableJson(`https://apply.workable.com/api/v3/accounts/${account}/jobs`, {
        query: "", location: [], department: [], worktype: [], remote: [], ...(next && { token: next }),
      })) as { results?: any[]; nextPage?: string };
      for (const r of page.results ?? []) if (WORKABLE_PLACE[r.workplace]) workplaces.set(r.shortcode, WORKABLE_PLACE[r.workplace]);
      next = page.nextPage;
    } while (next);
  } catch (error) {
    // The widget's remote flag will do.
    if (error instanceof LongWait) workableRestsUntil = error.until;
  }
  return (data.jobs ?? []).flatMap((job): BoardJob[] => {
    const postedAt = postedDate(job.published_on ?? job.created_at);
    const applyUrl = httpsOnly(job.url) ?? httpsOnly(job.shortlink);
    const title = decodeEntities(String(job.title ?? "")).trim();
    if (!postedAt || !applyUrl || !title) return [];
    const locations = (job.locations ?? []).map((l: any) => place(l.city, l.region, l.country));
    const where = locations.join("; ") || place(job.city, job.state, job.country);
    const label = workplaces.get(job.shortcode) ?? (job.telecommuting ? "remote" : null);
    return [{
      ...base, company: base.company, id: `workable-${account}-${job.shortcode}`, title, ...workplaceOf(label, where),
      category: guessCategory(title, `${job.department ?? ""} ${job.function ?? ""}`), type: job.employment_type || null,
      hiresIn: clip(where || "On-site"), applyUrl, salary: null, postedAt, teamZone: null, coreHours: null,
      description: htmlToLines([job.description, job.requirements, job.benefits].filter(Boolean).join("\n")),
    }];
  });
}

// SmartRecruiters ----------------------------------------------------------------------------

async function readSmartRecruiters(token: string, base: Base, known?: KnownJobs, only?: Only): Promise<BoardJob[]> {
  const company = encodeURIComponent(token);
  // Newest first: stop at the first job older than READ_DAYS. At most 1,000 jobs.
  const listed: any[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = (await getJson(`https://api.smartrecruiters.com/v1/companies/${company}/postings?limit=100&offset=${offset}${only === "IN" ? "&country=in" : ""}`)) as { content?: any[] };
    const posts = page.content ?? [];
    const fresh = posts.filter((p) => { const at = postedDate(p.releasedDate); return at && daysAgo(at) <= READ_DAYS; });
    listed.push(...(only === "remote" ? fresh.filter((p) => p.location?.remote || p.location?.hybrid) : fresh));
    if (posts.length < 100 || fresh.length < posts.length) break;
  }

  const jobs: BoardJob[] = [];
  await each(dueNow(listed, (post) => known?.has(String(post.id)) ?? false), 4, async (post) => {
    const postedAt = postedDate(post.releasedDate)!;
    const title = decodeEntities(String(post.name ?? "")).trim();
    const loc = post.location ?? {};
    const where = place(loc.city, loc.region, country(loc.country));
    const label: Workplace = loc.remote ? "remote" : loc.hybrid ? "hybrid" : "onsite";
    const common = {
      ...base, id: `smartrecruiters-${company}-${post.id}`, title, ...workplaceOf(label, where),
      category: guessCategory(title, String(post.function?.label ?? "")), type: post.typeOfEmployment?.label ?? null,
      applyUrl: `https://jobs.smartrecruiters.com/${company}/${encodeURIComponent(post.id)}`, teamZone: null, coreHours: null,
    };
    if (!title) return;
    const saved = known?.get(String(post.id));
    if (saved && !textMissing(saved, postedAt)) {
      jobs.push({ ...common, ...saved, postedAt });
      return;
    }
    const detail = (await getJson(`https://api.smartrecruiters.com/v1/companies/${company}/postings/${encodeURIComponent(post.id)}`).catch(() => null)) as any;
    // Read next time rather than shown without a description.
    if (!detail) return;
    const sections = detail?.jobAd?.sections ?? {};
    jobs.push({
      ...common, applyUrl: httpsOnly(detail?.postingUrl) ?? common.applyUrl,
      hiresIn: clip((loc.remote ? `Remote, ${where}` : where) || "On-site"), salary: null, postedAt,
      description: htmlToLines(["companyDescription", "jobDescription", "qualifications", "additionalInformation"]
        .map((key) => sections[key]?.text).filter(Boolean).join("\n")),
    });
  });
  return jobs;
}

// Personio -----------------------------------------------------------------------------------

const xmlText = (xml: string, tag: string) => {
  const value = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";
  return decodeEntities(value.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")).trim();
};

/** The description blocks of a Personio job page, for feeds that leave descriptions out. */
async function personioDescription(url: string) {
  const html = await getText(url).catch(() => "");
  const start = html.indexOf("jb-description-item");
  if (start < 0) return [];
  let block = html.slice(html.lastIndexOf("<div", start), start + 30_000);
  for (const stop of ["<form", "application-form", "<footer"]) {
    const at = block.indexOf(stop);
    if (at > 0) block = block.slice(0, at);
  }
  return htmlToLines(block);
}

async function readPersonio(token: string, base: Base, known?: KnownJobs): Promise<BoardJob[]> {
  // Companies are on jobs.personio.de or jobs.personio.com.
  let host = `https://${token}.jobs.personio.de`;
  let xml = await getText(`${host}/xml`).catch(() => "");
  if (!xml.includes("<workzag-jobs")) {
    host = `https://${token}.jobs.personio.com`;
    xml = await getText(`${host}/xml`);
    if (!xml.includes("<workzag-jobs")) throw new Error(`200 Not a job board: ${host}/xml`);
  }
  const jobs = [...xml.matchAll(/<position>([\s\S]*?)<\/position>/g)].flatMap(([, position]): BoardJob[] => {
    const id = xmlText(position, "id");
    const title = xmlText(position, "name");
    const postedAt = postedDate(xmlText(position, "createdAt"));
    if (!id || !title || !postedAt) return [];
    const offices = [xmlText(position, "office"), ...[...position.matchAll(/<additionalOffice>([\s\S]*?)<\/additionalOffice>/g)].map((m) => decodeEntities(m[1]).trim())]
      .filter(Boolean).join("; ");
    const sections = [...position.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/g)]
      .map(([, d]) => `<h3>${xmlText(d, "name")}</h3>${xmlText(d, "value")}`).join("\n");
    return [{
      ...base, company: xmlText(position, "subcompany") || base.company, id: `personio-${encodeURIComponent(token)}-${id}`, title,
      ...workplaceOf(null, `${offices} ${title}`),
      category: guessCategory(title, `${xmlText(position, "department")} ${xmlText(position, "occupationCategory")}`),
      type: xmlText(position, "schedule") || null, hiresIn: clip(offices || "On-site"),
      applyUrl: httpsOnly(xmlText(position, "applyUrl")) ?? `${host}/job/${id}`,
      salary: null, postedAt, teamZone: null, coreHours: null, description: htmlToLines(sections),
    }];
  });
  // Some companies' feeds leave descriptions out: read them from the job's page, once.
  await each(jobs.filter((job) => !job.description.length), 2, async (job) => {
    const id = job.id.split("-").pop()!;
    job.description = known?.get(id)?.description ?? (daysAgo(job.postedAt) <= READ_DAYS ? await personioDescription(job.applyUrl) : []);
  });
  return jobs;
}

// Recruitee ----------------------------------------------------------------------------------

async function readRecruitee(token: string, base: Base): Promise<BoardJob[]> {
  const data = (await getJson(`https://${encodeURIComponent(token)}.recruitee.com/api/offers/`)) as { offers?: any[] };
  return (data.offers ?? []).flatMap((offer): BoardJob[] => {
    // "2026-12-15 10:26:39 UTC"
    const postedAt = postedDate(String(offer.published_at ?? offer.created_at ?? "").replace(" UTC", "Z").replace(" ", "T"));
    const applyUrl = httpsOnly(offer.careers_url);
    const title = decodeEntities(String(offer.title ?? "")).trim();
    if (offer.status !== "published" || !postedAt || !applyUrl || !title) return [];
    const label: Workplace = offer.remote ? "remote" : offer.hybrid ? "hybrid" : "onsite";
    const where = (offer.locations ?? []).map((l: any) => place(l.city, l.state, l.country)).join("; ") || offer.location || "";
    const pay = offer.salary ?? {};
    return [{
      ...base, company: offer.company_name || base.company, id: `recruitee-${encodeURIComponent(token)}-${offer.id}`, title,
      ...workplaceOf(label, where), category: guessCategory(title, `${offer.department ?? ""} ${offer.category_code ?? ""}`),
      type: offer.employment_type_code ?? null, hiresIn: clip(where || "On-site"), applyUrl,
      salary: salary(Number(pay.min) || null, Number(pay.max) || null, pay.currency, ({ year: "year", month: "month", hour: "hour" } as const)[pay.period as "year"]),
      postedAt, teamZone: null, coreHours: null,
      description: htmlToLines([offer.description, offer.requirements].filter(Boolean).join("\n")),
    }];
  });
}

// Breezy HR ----------------------------------------------------------------------------------

async function readBreezy(token: string, base: Base, known?: KnownJobs): Promise<BoardJob[]> {
  const data = (await getJson(`https://${encodeURIComponent(token)}.breezy.hr/json`)) as any[];
  if (!Array.isArray(data)) throw new Error(`200 Not a job board: ${token}.breezy.hr`);
  const jobs: BoardJob[] = [];
  await each(data, 3, async (post) => {
    const postedAt = postedDate(post.published_date);
    const applyUrl = httpsOnly(post.url);
    const title = decodeEntities(String(post.name ?? "")).trim();
    if (!postedAt || !applyUrl || !title || daysAgo(postedAt) > READ_DAYS) return;
    const loc = post.location ?? {};
    const where = loc.name ? place(loc.name, loc.country?.name) : "";
    const label: Workplace | null = loc.is_remote ? "remote" : null;
    const id = String(post.id);
    // Breezy's list has no description: the job's page carries it for search engines.
    const saved = known?.get(id);
    let description = saved?.description ?? [];
    if (!saved || textMissing(saved, postedAt)) {
      const ld = jobPostingLd(await getText(applyUrl).catch(() => ""));
      description = htmlToLines(String(ld?.description ?? ""));
    }
    jobs.push({
      ...base, company: post.company?.name || base.company, id: `breezy-${encodeURIComponent(token)}-${id}`, title,
      ...(String(post.company?.logo_url ?? "").startsWith("https://") && { companyLogo: post.company.logo_url }),
      ...workplaceOf(label, where), category: guessCategory(title, String(post.department ?? "")), type: post.type?.name ?? null,
      hiresIn: clip(where || "On-site"), applyUrl, salary: parsePay(post.salary), postedAt, teamZone: null, coreHours: null, description,
    });
  });
  return jobs;
}

// Rippling -----------------------------------------------------------------------------------

/** Rippling's public board API: the list has no dates, so each new job's details are asked for once. */
async function readRippling(token: string, base: Base, known?: KnownJobs): Promise<BoardJob[]> {
  const api = `https://api.rippling.com/platform/api/ats/v1/board/${encodeURIComponent(token)}/jobs`;
  const list = (await getJson(api)) as any[];
  if (!Array.isArray(list)) throw new Error(`200 Not a job board: ats.rippling.com/${token}`);
  const jobs: BoardJob[] = [];
  await each(list, 3, async (post) => {
    const id = String(post.uuid ?? "");
    const title = decodeEntities(String(post.name ?? "")).trim();
    const applyUrl = httpsOnly(post.url);
    if (!id || !title || !applyUrl) return;
    const saved = known?.get(id);
    let detail: any = null;
    if (!saved) detail = await getJson(`${api}/${encodeURIComponent(id)}`).catch(() => null);
    const postedAt = saved?.postedAt ?? postedDate(detail?.createdOn);
    if (!postedAt || daysAgo(postedAt) > READ_DAYS) return;
    const where = saved?.hiresIn ?? (detail?.workLocations ?? [post.workLocation?.label]).filter(Boolean).join("; ");
    const description = saved?.description ?? htmlToLines([detail?.description?.company, detail?.description?.role].filter(Boolean).join("\n"));
    const pay = detail?.payRangeDetails?.[0];
    jobs.push({
      ...base, company: detail?.companyName || base.company, id: `rippling-${encodeURIComponent(token)}-${id}`, title,
      ...workplaceOf(null, where), category: guessCategory(title, String(post.department?.label ?? "")),
      type: detail?.employmentType?.id ?? null, hiresIn: clip(where || "On-site"), applyUrl,
      salary: saved?.salary ?? (pay ? salary(Number(pay.rangeStart) || null, Number(pay.rangeEnd) || null, pay.currency, pay.frequency === "HOURLY" ? "hour" : "year") : null),
      postedAt, teamZone: null, coreHours: null, description,
    });
  });
  return jobs;
}

// Gem ----------------------------------------------------------------------------------------

/** Gem's public job board API: one list with descriptions, dates and remote or hybrid. */
async function readGem(token: string, base: Base): Promise<BoardJob[]> {
  const list = (await getJson(`https://api.gem.com/job_board/v0/${encodeURIComponent(token)}/job_posts/`)) as any[];
  if (!Array.isArray(list)) throw new Error(`200 Not a job board: jobs.gem.com/${token}`);
  return list.flatMap((post): BoardJob[] => {
    const postedAt = postedDate(post.first_published_at ?? post.created_at);
    const applyUrl = httpsOnly(post.absolute_url);
    const title = decodeEntities(String(post.title ?? "")).trim();
    if (!postedAt || !applyUrl || !title) return [];
    const where = [post.location?.name, ...(post.offices ?? []).map((o: any) => o.location?.name)].filter(Boolean)
      .filter((v: string, i: number, all: string[]) => all.indexOf(v) === i).join("; ");
    const label: Workplace | null = post.location_type === "remote" ? "remote" : post.location_type === "hybrid" ? "hybrid"
      : post.location_type === "in_office" || post.location_type === "onsite" ? "onsite" : null;
    return [{
      ...base, id: `gem-${encodeURIComponent(token)}-${post.id}`, title,
      ...workplaceOf(label, where), category: guessCategory(title, (post.departments ?? []).map((d: any) => d.name).join(" ")),
      type: post.employment_type ?? null, hiresIn: clip(where || "On-site"), applyUrl, salary: null,
      postedAt, teamZone: null, coreHours: null, description: htmlToLines(String(post.content ?? "")),
    }];
  });
}

// Teamtailor ---------------------------------------------------------------------------------

const TEAMTAILOR_PLACE: Record<string, Workplace> = { fully: "remote", hybrid: "hybrid", temporary: "hybrid", onsite: "onsite" };

/** A company's Teamtailor RSS feed: its name and every job, with descriptions. Exported for tests. */
export function teamtailorFeed(xml: string, token: string, base: Base) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  const company = xmlText(xml.split("<item>")[0], "title") || base.company;
  const jobs = items.flatMap((item): BoardJob[] => {
    const title = xmlText(item, "title");
    const applyUrl = httpsOnly(xmlText(item, "link"));
    const postedAt = postedDate(xmlText(item, "pubDate"));
    const id = applyUrl?.match(/\/jobs\/(\d+)/)?.[1] ?? xmlText(item, "guid");
    if (!title || !applyUrl || !postedAt || !id) return [];
    const where = [...item.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)]
      .map(([, l]) => place(xmlText(l, "tt:city") || xmlText(l, "tt:name"), xmlText(l, "tt:country"))).filter(Boolean).join("; ");
    const { remote, workplace } = workplaceOf(TEAMTAILOR_PLACE[xmlText(item, "remoteStatus")] ?? null, where);
    return [{
      ...base, company, id: `teamtailor-${encodeURIComponent(token)}-${id}`, title, remote, workplace,
      category: guessCategory(title, `${xmlText(item, "tt:role")} ${xmlText(item, "tt:department")}`), type: null,
      hiresIn: clip((remote ? (where ? `Remote, ${where}` : "Remote") : where) || "On-site"), applyUrl,
      salary: null, postedAt, teamZone: null, coreHours: null, description: htmlToLines(xmlText(item, "description")),
    }];
  });
  return { items: items.length, jobs };
}

/**
 * A Teamtailor board's address: "acme" is acme.teamtailor.com ("acme.na" too, for North America), and a
 * whole host like "careers.acme.com" is a board on the company's own address. Exported for tests.
 */
export const teamtailorHost = (token: string) => `https://${token.split(".").length > 2 ? token : `${token}.teamtailor.com`}`;

async function readTeamtailor(token: string, base: Base): Promise<BoardJob[]> {
  const jobs = new Map<string, BoardJob>();
  for (let offset = 0; offset < 1000; offset += 100) {
    const xml = await getText(`${teamtailorHost(token)}/jobs.rss?per_page=100&offset=${offset}`);
    if (!xml.includes("<rss")) throw new Error(`200 Not a job board: ${teamtailorHost(token)}`);
    const page = teamtailorFeed(xml, token, base);
    for (const job of page.jobs) jobs.set(job.id, job);
    if (page.items < 100) break;
  }
  return [...jobs.values()];
}

// Pinpoint -----------------------------------------------------------------------------------

const PINPOINT_PLACE: Record<string, Workplace> = { remote: "remote", hybrid: "hybrid", onsite: "onsite" };
const PINPOINT_PERIODS = { year: "year", month: "month", hour: "hour" } as const;

/** Pinpoint's public list has everything but the date, which each new job's page gives to search engines. */
async function readPinpoint(token: string, base: Base, known?: KnownJobs): Promise<BoardJob[]> {
  const data = ((await getJson(`https://${encodeURIComponent(token)}.pinpointhq.com/postings.json`)) as { data?: any[] }).data;
  if (!Array.isArray(data)) throw new Error(`200 Not a job board: ${token}.pinpointhq.com`);
  const jobs: BoardJob[] = [];
  await each(dueNow(data, (post) => known?.has(String(post.id)) ?? false), 2, async (post) => {
    const id = String(post.id);
    const title = decodeEntities(String(post.title ?? "")).trim();
    const applyUrl = httpsOnly(post.url);
    if (!title || !applyUrl) return;
    const saved = known?.get(id);
    const ld = saved ? null : jobPostingLd(await getText(applyUrl).catch(() => ""));
    const postedAt = saved?.postedAt ?? postedDate(ld?.datePosted);
    if (!postedAt) return;
    const loc = post.location ?? {};
    const { remote, workplace } = workplaceOf(PINPOINT_PLACE[post.workplace_type] ?? null, String(loc.name ?? ""));
    const where = place(loc.city || loc.name, loc.province);
    const sections = [["", post.description], [post.key_responsibilities_header, post.key_responsibilities],
      [post.skills_knowledge_expertise_header, post.skills_knowledge_expertise], [post.benefits_header, post.benefits]];
    jobs.push({
      ...base, company: ld?.hiringOrganization?.name || base.company, id: `pinpoint-${encodeURIComponent(token)}-${id}`, title, remote, workplace,
      category: guessCategory(title, String(post.job?.department?.name ?? "")), type: post.employment_type_text ?? null,
      hiresIn: clip((remote && !/remote/i.test(where) ? (where ? `Remote, ${where}` : "Remote") : where) || "On-site"), applyUrl,
      salary: post.compensation_visible
        ? salary(Number(post.compensation_minimum) || null, Number(post.compensation_maximum) || null, post.compensation_currency, PINPOINT_PERIODS[post.compensation_frequency as "year"])
        : null,
      postedAt, teamZone: null, coreHours: null,
      description: htmlToLines(sections.filter(([, html]) => html).map(([header, html]) => `${header ? `<h3>${header}</h3>` : ""}${html}`).join("\n")),
    });
  });
  return jobs;
}

// Oracle Recruiting --------------------------------------------------------------------------

/** An Oracle careers site's token: "host/site", as in https://host.oraclecloud.com/hcmUI/CandidateExperience/en/sites/site. */
export function oracleParts(token: string) {
  const [name, site] = token.split("/");
  const host = `https://${name}.oraclecloud.com`;
  return { api: `${host}/hcmRestApi/resources/latest`, page: `${host}/hcmUI/CandidateExperience/en/sites/${site}`, site };
}

/** Oracle's own code ("ORA_REMOTE") or the company's words for where a job is done. */
const oraclePlace = (post: any): Workplace | null => {
  const label = `${post.WorkplaceTypeCode ?? ""} ${post.WorkplaceType ?? ""}`;
  return /hybrid/i.test(label) ? "hybrid" : /remote/i.test(label) ? "remote" : /on_?-?\s?site/i.test(label) ? "onsite" : null;
};

/** Whether an Oracle job is remote or hybrid, by its workplace or else its locations and title. */
const oracleAway = (post: any) =>
  workplaceOf(oraclePlace(post), `${[post.PrimaryLocation, ...(post.secondaryLocations ?? []).map((l: any) => l.Name)].join("; ")} ${post.Title ?? ""}`).workplace !== "onsite";

/** One page of an Oracle site's jobs, newest first. */
export async function oraclePage(token: string, limit: number, offset = 0, location?: string) {
  const { api, site } = oracleParts(token);
  const finder = `findReqs;siteNumber=${encodeURIComponent(site)},limit=${limit},offset=${offset},sortBy=POSTING_DATES_DESC${location ? `,selectedLocationsFacet=${location}` : ""}`;
  const data = (await getJson(`${api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=${finder}`)) as { items?: any[] };
  return { total: Number(data.items?.[0]?.TotalJobsCount ?? 0), posts: (data.items?.[0]?.requisitionList ?? []) as any[] };
}

/** Oracle's id for India in a site's location filter; null when the site has no jobs there. */
async function oracleIndia(token: string) {
  const { api, site } = oracleParts(token);
  const finder = `findReqs;siteNumber=${encodeURIComponent(site)},facetsList=LOCATIONS,limit=1`;
  const data = (await getJson(`${api}/recruitingCEJobRequisitions?onlyData=true&expand=locationsFacet&finder=${finder}`)) as { items?: any[] };
  const india = (data.items?.[0]?.locationsFacet ?? []).find((l: any) => l.Name === "India");
  return india ? String(india.Id) : null;
}

async function readOracle(token: string, base: Base, known?: KnownJobs, only?: Only): Promise<BoardJob[]> {
  const { api, page, site } = oracleParts(token);
  const location = only === "IN" ? await oracleIndia(token) : undefined;
  if (location === null) return [];
  // Newest first: stop at the first job older than READ_DAYS. At most 1,000 jobs.
  const listed: any[] = [];
  for (let offset = 0; offset < 1000; offset += 200) {
    const { posts } = await oraclePage(token, 200, offset, location);
    const fresh = posts.filter((p) => { const at = postedDate(p.PostedDate); return at && daysAgo(at) <= READ_DAYS; });
    listed.push(...(only === "remote" ? fresh.filter((p) => oracleAway(p)) : fresh));
    if (posts.length < 200 || fresh.length < posts.length) break;
  }

  const jobs: BoardJob[] = [];
  await each(dueNow(listed, (post) => known?.has(String(post.Id)) ?? false), 2, async (post) => {
    const id = String(post.Id ?? "");
    const title = decodeEntities(String(post.Title ?? "")).trim();
    if (!id || !title) return;
    const where = [post.PrimaryLocation, ...(post.secondaryLocations ?? []).map((l: any) => l.Name)].filter(Boolean).join("; ");
    const common = {
      ...base, id: `oracle-${encodeURIComponent(token)}-${id}`, title, ...workplaceOf(oraclePlace(post), `${where} ${title}`),
      type: post.JobSchedule ?? null, applyUrl: `${page}/job/${encodeURIComponent(id)}`, teamZone: null, coreHours: null,
    };
    const saved = known?.get(id);
    if (saved) {
      jobs.push({ ...common, category: guessCategory(title, String(post.JobFunction ?? "")), ...saved });
      return;
    }
    const finder = `ById;Id=%22${encodeURIComponent(id)}%22,siteNumber=${encodeURIComponent(site)}`;
    const detail = (await getJson(`${api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=${finder}`)
      .then((d) => (d as { items?: any[] }).items?.[0]).catch(() => null));
    // Read next time rather than shown without a description.
    if (!detail) return;
    const postedAt = postedDate(detail.ExternalPostedStartDate ?? post.PostedDate);
    if (!postedAt) return;
    jobs.push({
      ...common, category: guessCategory(title, `${detail.JobFunction ?? ""} ${detail.Category ?? ""}`),
      hiresIn: clip((common.remote && !/remote/i.test(where) ? (where ? `Remote, ${where}` : "Remote") : where) || "On-site"), salary: null, postedAt,
      description: htmlToLines([detail.ExternalDescriptionStr, detail.ExternalResponsibilitiesStr, detail.ExternalQualificationsStr].filter(Boolean).join("\n")),
    });
  });
  return jobs;
}

/** The company's name from its Oracle careers page; null when the page only says something like "Careers". */
export async function oracleName(token: string) {
  const html = await getText(oracleParts(token).page).catch(() => "");
  for (const property of ["og:site_name", "og:title"]) {
    const value = html.match(new RegExp(`<meta[^>]+property="${property}"[^>]+content="([^"]+)"`, "i"))?.[1];
    const name = oracleCompany(value ? decodeEntities(value) : "");
    if (name) return name;
  }
  return null;
}
/** "Oracle Careers" → "Oracle"; "JPMC Candidate Experience page" → "JPMC"; "Candidate Experience site" → null. Exported for tests. */
export function oracleCompany(title: string) {
  const name = title.replace(/\s*candidate experience( (site|page))?/i, "").replace(/^\s*(careers|jobs)\s+(at|@|with)\s+/i, "").replace(/[\s|–-]+(external\s+)?(careers?|jobs|career (site|page|portal)|job (search|site))\s*$/i, "").trim();
  return !name || /^(external|internal|careers?|jobs?|home|career (site|page|portal)|job (search|site|openings)|current openings|welcome)( site| careers)?$/i.test(name) ? null : name;
}

// Keka ---------------------------------------------------------------------------------------

const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const KEKA_PERIODS: Record<number, "month" | "year"> = { 3: "month", 4: "year" };

/** Keka, used by Indian companies: the careers page names the company's id, which its public job list needs. */
async function readKeka(token: string, base: Base): Promise<BoardJob[]> {
  const host = `https://${encodeURIComponent(token)}.keka.com`;
  const id = (await getText(`${host}/careers/`)).match(GUID)?.[0];
  if (!id) throw new Error(`200 Not a job board: ${host}/careers/`);
  const list = (await getJson(`${host}/careers/api/embedjobs/default/active/${id}`)) as any[];
  if (!Array.isArray(list)) throw new Error(`200 Not a job board: ${host}/careers/`);
  return kekaJobs(list, token, base);
}
/** Exported for tests. */
export function kekaJobs(list: any[], token: string, base: Base) {
  return list.flatMap((post): BoardJob[] => {
    const title = decodeEntities(String(post.title ?? "")).trim();
    const postedAt = postedDate(post.publishedOn);
    if (!post.id || !title || !postedAt) return [];
    // Companies often leave the country out; one whose pay is in rupees is in India.
    const country = post.salaryRange?.currency === "INR" ? "India" : "";
    const where = (post.jobLocations ?? []).map((l: any) => place(l.city || l.name, l.countryName || country)).join("; ");
    const { remote, workplace } = workplaceOf(null, `${(post.jobLocations ?? []).map((l: any) => l.name).join(" ")} ${title}`);
    const pay = post.salaryRange ?? {};
    return [{
      ...base, id: `keka-${encodeURIComponent(token)}-${post.id}`, title, remote, workplace,
      category: guessCategory(title, String(post.departmentName ?? "")), type: null,
      hiresIn: clip((remote && !/remote/i.test(where) ? (where ? `Remote, ${where}` : "Remote") : where) || country || "On-site"),
      applyUrl: `https://${encodeURIComponent(token)}.keka.com/careers/jobdetails/${post.id}`,
      salary: salary(Number(pay.minimum) || null, Number(pay.maximum) || null, pay.currency, KEKA_PERIODS[pay.salaryPeriod]),
      postedAt, teamZone: null, coreHours: null, description: htmlToLines(String(post.description ?? "")),
    }];
  });
}

// Zoho Recruit -------------------------------------------------------------------------------

/** A Zoho board's token is "acme.in": the company and Zoho's data centre, as in acme.zohorecruit.in. */
export function zohoHost(token: string) {
  const [name, region] = token.split(".");
  return `https://${encodeURIComponent(name)}.zohorecruit.${region}`;
}
/** Zoho's careers page carries its whole job list in a hidden field. Exported for tests. */
export function zohoJobs(html: string, token: string, base: Base): BoardJob[] | null {
  const field = [...html.matchAll(/<input\b[^>]*?\bvalue="([^"]*)"/g)].map((m) => m[1]).find((v) => /^\[\s*(\]|\{)/.test(v) && (v.length < 5 || v.includes("Posting_Title&#34;:")));
  if (!field) return null;
  return (JSON.parse(decodeEntities(field)) as any[]).flatMap((post): BoardJob[] => {
    const title = String(post.Posting_Title ?? post.Job_Opening_Name ?? "").trim();
    const postedAt = postedDate(post.Date_Opened);
    if (!post.id || !title || !postedAt || post.Publish === false) return [];
    const where = place(post.City, post.State, post.Country);
    const { remote, workplace } = workplaceOf(post.Remote_Job ? "remote" : null, `${where} ${title}`);
    return [{
      ...base, id: `zoho-${encodeURIComponent(token)}-${post.id}`, title, remote, workplace,
      category: guessCategory(title, String(post.Industry ?? "")), type: post.Job_Type ?? null,
      hiresIn: clip((remote && !/remote/i.test(where) ? (where ? `Remote, ${where}` : "Remote") : where) || "On-site"),
      applyUrl: `${zohoHost(token)}/jobs/Careers/${post.id}`, salary: null, postedAt, teamZone: null, coreHours: null,
      description: htmlToLines(String(post.Job_Description ?? "").replace(/\r?\n/g, "<br>").replace(/\s*•\s*/g, "<br>• ")),
    }];
  });
}
async function readZoho(token: string, base: Base): Promise<BoardJob[]> {
  const jobs = zohoJobs(await getText(`${zohoHost(token)}/jobs/Careers`), token, base);
  if (!jobs) throw new Error(`200 Not a job board: ${zohoHost(token)}/jobs/Careers`);
  return jobs;
}

// HiBob ----------------------------------------------------------------------------------------

const hibobHost = (token: string) => `https://${encodeURIComponent(token)}.careers.hibob.com`;
const HIBOB_PLACE: Record<string, Workplace> = { remote: "remote", hybrid: "hybrid", on_site: "onsite" };
/** HiBob's word for what pay covers: "Yearly", "per hour". */
const hibobPeriod = (period: unknown) => {
  const said = String(period ?? "");
  return /year|annual|annum/i.test(said) ? "year" : /month/i.test(said) ? "month" : /hour/i.test(said) ? "hour" : undefined;
};

/** Every job on a HiBob careers site, from the list its own page loads. Exported for tests. */
export function hibobJobs(list: any[], token: string, base: Base): BoardJob[] {
  return list.flatMap((post): BoardJob[] => {
    const title = decodeEntities(String(post.title ?? "")).trim();
    const postedAt = postedDate(post.publishedAt);
    if (!post.id || !title || !postedAt) return [];
    const where = post.hideLocationInformation ? "" : place(post.site, post.country);
    const { remote, workplace } = workplaceOf(HIBOB_PLACE[post.workspaceTypeId] ?? null, `${post.workspaceType ?? ""} ${where}`);
    const labels = post.sectionLabels ?? {};
    const sections = [["", post.description], [labels.responsibilities ?? "Responsibilities", post.responsibilities],
      [labels.requirements ?? "Requirements", post.requirements], [labels.benefits ?? "Benefits", post.benefits]];
    return [{
      ...base, id: `hibob-${encodeURIComponent(token)}-${post.id}`, title, remote, workplace,
      category: guessCategory(title, String(post.department ?? "")), type: post.employmentType || null,
      hiresIn: clip((remote && !/remote/i.test(where) ? (where ? `Remote, ${where}` : "Remote") : where) || (workplace === "hybrid" ? "Hybrid" : "On-site")),
      applyUrl: `${hibobHost(token)}/jobs/${encodeURIComponent(post.id)}`,
      salary: salary(post.payTransparencyMinSalary, post.payTransparencyMaxSalary, post.payTransparencySalaryCurrency, hibobPeriod(post.payTransparencySalaryPayPeriod)),
      postedAt, teamZone: null, coreHours: null,
      description: htmlToLines(sections.filter(([, html]) => html).map(([header, html]) => `${header ? `<h3>${header}</h3>` : ""}${html}`).join("\n")),
    }];
  });
}
/** The careers page names its company in a header; without it HiBob doesn't answer. */
async function readHibob(token: string, base: Base): Promise<BoardJob[]> {
  const data = (await getJson(`${hibobHost(token)}/api/job-ad`, undefined, undefined, { companyidentifier: token })) as { jobAdDetails?: any[] };
  if (!Array.isArray(data.jobAdDetails)) throw new Error(`200 Not a job board: ${hibobHost(token)}`);
  return hibobJobs(data.jobAdDetails, token, base);
}

// JazzHR ---------------------------------------------------------------------------------------

const jazzHost = (token: string) => `https://${encodeURIComponent(token)}.applytojob.com`;
/** JazzHR jobs one company can have on the site at a time: some post the same few roles dozens of times over. */
export const JAZZ_MAX = 15;
/** Work done away from a desk: on JazzHR mostly drivers, home care and shops, whatever their listing says of remote. */
const JAZZ_NOT = new Set(["trades", "logistics", "healthcare", "hospitality", "manufacturing", "realestate"]);
/** Paid only by what they sell, or not a job with the company at all. */
const JAZZ_UNPAID = /\b1099\b|commission[- ]only|100% commission|owner[- ]operator|independent (contractor|agent)|be your own boss|(life|health) insurance (agent|sales)/i;
const JAZZ_TYPES: Record<string, string> = { FULL_TIME: "Full-time", PART_TIME: "Part-time", CONTRACTOR: "Contract", TEMPORARY: "Temporary", INTERN: "Internship" };

type JazzPost = { id: string; url: string; title: string; where: string; department: string };
/** The jobs on a JazzHR careers page. Exported for tests. */
export function jazzList(html: string, token: string): JazzPost[] {
  const words = (text: string | undefined) => decodeEntities((text ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return html.split(/<h3 class=['"]list-group-item-heading['"]>/).slice(1).flatMap((row) => {
    const link = row.match(/<a href="https?:\/\/[a-z0-9.-]+\/apply\/([A-Za-z0-9]+)(\/[^"?#]*)?[^"]*">([\s\S]*?)<\/a>/);
    if (!link) return [];
    return [{
      id: link[1], url: `${jazzHost(token)}/apply/${link[1]}${link[2] ?? ""}`, title: words(link[3]),
      where: words(row.match(/fa-map-marker['"]><\/i>([^<]*)/)?.[1]), department: words(row.match(/fa-sitemap['"]><\/i>([^<]*)/)?.[1]),
    }];
  });
}

/** Remote desk jobs, and hybrid ones: the only JazzHR jobs we take, as most of the rest are local shift work. Null for the others. Exported for tests. */
export function jazzWorkplace({ title, where, department }: Pick<JazzPost, "title" | "where" | "department">): "remote" | "hybrid" | null {
  const { workplace } = workplaceOf(null, `${where} ${title}`);
  if (workplace === "onsite" || JAZZ_UNPAID.test(title) || JAZZ_NOT.has(guessCategory(title, department))) return null;
  // A hybrid job we can't place is more often a clinic's or a workshop's than an office's.
  return workplace === "hybrid" && guessCategory(title, department) === "other" ? null : workplace;
}

/** Jobs whose page gives no date. They can't be shown, so they aren't asked for again until the server restarts. */
const jazzUndated = new Set<string>();

async function readJazz(token: string, base: Base, known?: KnownJobs): Promise<BoardJob[]> {
  const response = await fetch(`${jazzHost(token)}/apply`, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${jazzHost(token)}/apply`);
  // A company that left JazzHR sends its page to jazzhr.com.
  if (!new URL(response.url).hostname.endsWith(".applytojob.com")) throw new Error(`200 Not a job board: ${jazzHost(token)}`);
  const wanted = jazzList(await response.text(), token).flatMap((post) => {
    const workplace = jazzWorkplace(post);
    return workplace && post.title ? [{ ...post, workplace }] : [];
  });
  const jobs: BoardJob[] = [];
  let room = JAZZ_MAX;
  // Saved ones first, so a company at its limit keeps the same jobs instead of swapping them at every read.
  for (const post of [...wanted.filter((p) => known?.has(p.id)), ...wanted.filter((p) => !known?.has(p.id))]) {
    const saved = known?.get(post.id);
    const key = `${token}/${post.id}`;
    if (!saved && (room <= 0 || jazzUndated.has(key))) continue;
    let ld: Record<string, any> | null = null;
    if (!saved || textMissing(saved, saved.postedAt)) {
      await sleep(300);
      ld = jobPostingLd(await getText(post.url));
    }
    // The first date we saw stays, so a job posted again every week doesn't look new.
    const postedAt = saved?.postedAt ?? postedDate(ld?.datePosted);
    if (!postedAt) {
      jazzUndated.add(key);
      continue;
    }
    if (!pastShowing(postedAt)) room--;
    const lives = [ld?.applicantLocationRequirements].flat().map((area) => country(area?.name)).filter(Boolean);
    const city = /^remote$/i.test(post.where) ? "" : post.where;
    const pay = ld?.baseSalary?.value;
    jobs.push({
      ...base, company: ld?.hiringOrganization?.name || base.company, id: `jazzhr-${encodeURIComponent(token)}-${post.id}`, title: post.title,
      remote: post.workplace === "remote", workplace: post.workplace, category: guessCategory(post.title, post.department),
      type: ld ? JAZZ_TYPES[[ld.employmentType].flat()[0]] ?? null : saved?.savedType ?? null,
      hiresIn: saved?.hiresIn ?? clip(post.workplace === "remote" ? place("Remote", ...(city ? [city.replace(/^remote[ ,-]*/i, "")] : lives)) : city || "Hybrid"),
      applyUrl: post.url,
      salary: saved?.salary ?? salary(pay?.minValue, pay?.maxValue, ld?.baseSalary?.currency, ({ YEAR: "year", MONTH: "month", HOUR: "hour" } as const)[pay?.unitText as "YEAR"]),
      postedAt, teamZone: null, coreHours: null,
      description: ld ? htmlToLines(String(ld.description ?? "")) : saved?.description ?? [],
    });
  }
  return jobs;
}

// Paylocity ------------------------------------------------------------------------------------

const PAYLOCITY = "https://recruiting.paylocity.com/recruiting/jobs";
/** Paylocity gives countries in three letters. */
const PAYLOCITY_COUNTRY: Record<string, string> = { USA: "US", CAN: "CA", GBR: "GB", AUS: "AU", IND: "IN", PHL: "PH", FRA: "FR", DEU: "DE", IRL: "IE", MEX: "MX", JPN: "JP", NLD: "NL", ESP: "ES", ITA: "IT", BRA: "BR", SGP: "SG", NZL: "NZ" };

/** The jobs in a Paylocity careers page, and the company's name from its title. Null when it isn't one. Exported for tests. */
export function paylocityList(html: string): { name: string | null; posts: any[] } | null {
  const data = html.match(/window\.pageData\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/)?.[1];
  if (!data) return null;
  let posts: unknown;
  try {
    posts = JSON.parse(data).Jobs;
  } catch {
    return null;
  }
  if (!Array.isArray(posts)) return null;
  const name = decodeEntities(html.match(/<title>([^<]*)/i)?.[1] ?? "").replace(/\s+-\s+Job Opportunities\s*$/i, "").trim();
  return { name: name || null, posts: posts.filter((post) => post?.JobId && !post.IsInternal) };
}

export async function paylocityPage(token: string) {
  const page = paylocityList(await getText(`${PAYLOCITY}/All/${encodeURIComponent(token)}`));
  if (!page) throw new Error(`200 Not a job board: ${PAYLOCITY}/All/${token}`);
  return page;
}

/**
 * Where a Paylocity job is done and hires. A job marked remote is hybrid when its second code is 1, as its
 * page says ("Hybrid Remote"); one not marked can still say hybrid in its location or title. Exported for tests.
 */
export function paylocityPlace(post: any): { remote: boolean; workplace: Workplace; hiresIn: string } {
  const label: Workplace | null = post.IsRemote ? (post.IndeedRemoteType === 1 ? "hybrid" : "remote") : null;
  const named = String(post.LocationName ?? "").trim();
  const at = workplaceOf(label, `${named} ${post.JobTitle ?? ""}`);
  const loc = post.JobLocation ?? {};
  const code = PAYLOCITY_COUNTRY[String(loc.Country ?? "").toUpperCase()];
  // A remote job's own words can say which states it hires in: "US Remote - WA, NM or TX applicants only".
  const said = /remote worker/i.test(named) ? "" : named;
  const where = place(...(loc.City && !(at.remote && /remote/i.test(said)) ? [loc.City, loc.State] : [said]), code && country(code));
  const word = at.remote ? "Remote" : at.workplace === "hybrid" ? "Hybrid" : "";
  return { ...at, hiresIn: clip((word && !where.toLowerCase().includes(word.toLowerCase()) ? place(word, where) : where) || "On-site") };
}

/** Pay in a company's own words: the first amount or range in dollars, as "$180,000.00-$215,000.00 annually + Bonus". Exported for tests. */
export function paylocityPay(text: string, countryCode?: string) {
  const range = text.match(/\$\s*(\d[\d,]*(?:\.\d+)?)\s*(k\b)?(?:\s*(?:-|–|—|to)\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k\b)?)?/i);
  if (!range) return null;
  const amount = (digits: string, thousands: unknown) => Number(digits.replace(/,/g, "")) * (thousands ? 1000 : 1);
  const [, low, lowK, high, highK] = range;
  const max = high ? amount(high, highK) : undefined;
  // "$150-$300K": the K is for both.
  const min = amount(low, lowK || (highK && Number(low.replace(/,/g, "")) < 1000));
  return salary(min, max, /\bCAD\b/.test(text) || (countryCode === "CAN" && !/\bUSD\b/.test(text)) ? "CAD" : "USD", "year", text);
}

/** A Paylocity job page's text, type and pay. Exported for tests. */
export function paylocityDetail(html: string) {
  const start = html.indexOf('class="job-preview-details"');
  const end = html.indexOf('class="preview-bottom-apply-btn"', start);
  if (start < 0) return null;
  const parts = new Map(html.slice(start, end < 0 ? undefined : end).split(/<div class="job-listing-header"[^>]*>/).slice(1).map((part) => {
    const close = part.indexOf("</div>");
    return [part.slice(0, close).trim(), part.slice(close + 6)] as const;
  }));
  const line = (name: string) => htmlToLines(parts.get(name) ?? "").join(" ").trim();
  const requirements = parts.get("Requirements");
  return {
    description: htmlToLines(`${parts.get("Description") ?? ""}${requirements ? `<h3>Requirements</h3>${requirements}` : ""}`),
    type: line("Job Type") || null, pay: line("Salary Description"),
  };
}

async function readPaylocity(token: string, base: Base, known?: KnownJobs, only?: Only): Promise<BoardJob[]> {
  const { posts } = await paylocityPage(token);
  const listed = posts.flatMap((post) => {
    const postedAt = postedDate(post.PublishedDate);
    const title = decodeEntities(String(post.JobTitle ?? "")).trim();
    const at = paylocityPlace(post);
    return postedAt && title && daysAgo(postedAt) <= READ_DAYS && (only !== "remote" || at.workplace !== "onsite") ? [{ post, id: String(post.JobId), postedAt, title, at }] : [];
  }).sort((a, b) => b.postedAt.localeCompare(a.postedAt));
  const jobs: BoardJob[] = [];
  await each(dueNow(listed, ({ id }) => known?.has(id) ?? false), 2, async ({ post, id, postedAt, title, at }) => {
    const applyUrl = `${PAYLOCITY}/Details/${encodeURIComponent(id)}/${encodeURIComponent(token)}`;
    const common = { ...base, id: `paylocity-${encodeURIComponent(token)}-${id}`, title, ...at, category: guessCategory(title, String(post.HiringDepartment ?? "")), applyUrl, postedAt, teamZone: null, coreHours: null };
    const saved = known?.get(id);
    if (saved && !textMissing(saved, postedAt)) {
      jobs.push({ ...common, type: saved.savedType ?? null, salary: saved.salary, description: saved.description });
      return;
    }
    await sleep(300);
    const detail = paylocityDetail(await getText(applyUrl).catch(() => ""));
    // Read next time rather than shown without a description.
    if (!detail) return;
    jobs.push({ ...common, type: detail.type, salary: paylocityPay(detail.pay, post.JobLocation?.Country), description: detail.description });
  });
  return jobs;
}

export const MORE_READERS: Partial<Record<Ats, (token: string, base: Base, known?: KnownJobs, only?: Only) => Promise<BoardJob[]>>> = {
  keka: readKeka,
  zoho: readZoho,
  hibob: readHibob,
  jazzhr: readJazz,
  paylocity: readPaylocity,
  rippling: readRippling,
  gem: readGem,
  workday: readWorkday,
  workable: readWorkable,
  smartrecruiters: readSmartRecruiters,
  personio: readPersonio,
  recruitee: readRecruitee,
  breezy: readBreezy,
  teamtailor: readTeamtailor,
  pinpoint: readPinpoint,
  oracle: readOracle,
};
