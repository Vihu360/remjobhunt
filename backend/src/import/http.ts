import type { Salary, Workplace } from "../jobs.ts";
import { REMOTE } from "./text.ts";

/** Shared by the board readers: requests, dates, pay and where a job is done. */

export const USER_AGENT = "RemotejobsImporter/0.1";

/** A 429 that asks for a longer wait than a request is worth: `until` is when the server takes requests again. */
export class LongWait extends Error {
  until: number;
  constructor(url: string, seconds: number) {
    super(`429 Too Many Requests, asked to wait ${Math.ceil(seconds / 60)} minutes, from ${url}`);
    this.until = Date.now() + seconds * 1000;
  }
}

/**
 * Spaces out the requests to one system, whoever makes them: at most one starts every `gapMs`. After a
 * refusal (429) none starts for `restMs`, then they go every `slowGapMs` for the next `slowMs`.
 */
export class Pace {
  #limits: { gapMs: number; slowGapMs: number; restMs: number; slowMs: number };
  #nextAt = 0;
  #restingUntil = 0;
  #slowUntil = 0;
  constructor(limits: { gapMs: number; slowGapMs: number; restMs: number; slowMs: number }) {
    this.#limits = limits;
  }
  /** Resolves when the caller may send its request. */
  async turn() {
    for (;;) {
      const now = Date.now();
      const at = Math.max(now, this.#nextAt, this.#restingUntil);
      this.#nextAt = at + (at < this.#slowUntil ? this.#limits.slowGapMs : this.#limits.gapMs);
      if (at > now) await new Promise((resolve) => setTimeout(resolve, at - now));
      // Refused while this one waited: it waits for the rest to end too.
      if (at >= this.#restingUntil) return;
    }
  }
  refused(seconds = 0) {
    this.#restingUntil = Date.now() + Math.max(this.#limits.restMs, seconds * 1000);
    this.#slowUntil = this.#restingUntil + this.#limits.slowMs;
    this.#nextAt = this.#restingUntil;
  }
}

/** Greenhouse refused our server above some 260 boards a minute, so it's asked at most 240. */
const GREENHOUSE = new Pace({ gapMs: 250, slowGapMs: 500, restMs: 15_000, slowMs: 5 * 60_000 });
export const greenhouseJson = (url: string) => getJson(url, undefined, GREENHOUSE);

/** GET (or POST `body` as JSON) and parse the answer, retrying server errors and 429s. A non-JSON answer means no board. */
export async function getJson(url: string, body?: unknown, pace?: Pace, headers?: Record<string, string>): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    let wait = attempt * 2000;
    await pace?.turn();
    try {
      const response = await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        headers: { ...headers, "user-agent": USER_AGENT, accept: "application/json", ...(body !== undefined && { "content-type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) {
        // BambooHR answers an unknown company with its sign-in page, not a 404.
        if (!response.headers.get("content-type")?.includes("json")) throw new Error(`200 Not a job board: ${url}`);
        return await response.json();
      }
      // Too many requests: wait as long as the server asks, then try again. Asked for more than a minute, give up now.
      const limited = response.status === 429;
      if (limited) {
        const seconds = Number(response.headers.get("retry-after")) || attempt * 10;
        if (seconds > 60) throw new LongWait(url, seconds);
        // With a pace, everyone rests, and the next turn comes after it.
        pace?.refused(Number(response.headers.get("retry-after")) || 0);
        wait = pace ? 0 : seconds * 1000;
      }
      // Other 4xx means the board is gone or renamed: retrying won't help.
      if ((response.status < 500 && !limited) || attempt === 3) throw new Error(`${response.status} ${response.statusText} from ${url}`);
    } catch (error) {
      if (attempt === 3 || (error instanceof Error && /^\d{3} /.test(error.message))) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

export const PERIODS: Record<string, Salary["period"]> = {
  "1 YEAR": "year", "1 MONTH": "month", "1 HOUR": "hour",
  "per-year-salary": "year", "per-month-salary": "month", "per-hour-wage": "hour",
};

/**
 * Pay as a board gives it. `label` is the board's own name for the range ("Hourly Expected Pay Range"),
 * which says the period when the system has no field for it; the amounts then have the last word.
 */
export function salary(min: unknown, max: unknown, currency: unknown, period: Salary["period"] | undefined, label = ""): Salary | null {
  const lo = typeof min === "number" && min > 0 ? min : null;
  const hi = typeof max === "number" && max > 0 ? max : null;
  const named = periodInLabel(label);
  if ((!lo && !hi) || typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency) || !(named ?? period)) return null;
  return plausiblePay({ min: Math.min(lo ?? hi!, hi ?? lo!), max: Math.max(lo ?? hi!, hi ?? lo!), currency, period: (named ?? period)! });
}

/** "Hourly Pay Range", "Monthly salary", "Annual base salary": the period a range's name gives, if any. */
export function periodInLabel(label: string): Salary["period"] | null {
  if (/\b(hourly|per hour|an hour|hour(ly)? rate|\/\s?h(ou)?r)\b/i.test(label)) return "hour";
  if (/\b(monthly|per month|a month|\/\s?mo(nth)?)\b/i.test(label)) return "month";
  if (/\b(annual(ly)?|yearly|per year|a year|per annum|\/\s?yr)\b/i.test(label)) return "year";
  return null;
}

/** Currencies worth roughly a dollar, where the size of a number says what period it can be. */
const DOLLAR_LIKE = new Set(["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "SGD"]);

/**
 * Pay whose amounts can't be for its period, corrected or dropped. Companies fill these ranges in by
 * hand: hourly wages filed as yearly ($21 to $23 "a year"), salaries in thousands ($190 to $290 "a year"
 * for $190K to $290K), placeholders ($0.01, $1 to $2) where a range is required but not wanted, and
 * ranges so wide they say nothing.
 */
export function plausiblePay(pay: Salary): Salary | null {
  const { min, max, period } = pay;
  // Placeholders, and ranges too wide to say anything ($2,000 to $500,000), in any currency.
  if (max < 5 || max > min * 8) return null;
  if (!DOLLAR_LIKE.has(pay.currency)) return pay;
  const as = (p: Salary["period"], scale = 1): Salary => ({ ...pay, min: min * scale, max: max * scale, period: p });
  if (period === "year") {
    if (max < 1_000) return min >= 100 ? as("year", 1_000) : max <= 200 ? as("hour") : null;
    if (max < 15_000) return as("month");
  }
  if (period === "month") {
    if (max <= 200) return as("hour");
    if (min >= 25_000) return as("year");
  }
  if (period === "hour") {
    if (min >= 15_000) return as("year");
    if (min >= 1_000) return as("month");
  }
  return pay;
}

export const clip = (text: string, length = 140) => (text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text);
/**
 * The date a board says a job was posted, or null without a usable one: such jobs aren't shown,
 * so a job never looks new only because we found it. A date more than a day ahead is a mistake.
 */
export function postedDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const time = typeof value === "number" ? value : Date.parse(String(value));
  if (!Number.isFinite(time) || time <= 0 || time > Date.now() + 86_400_000) return null;
  return new Date(Math.min(time, Date.now())).toISOString();
}

/** Readers that page newest first stop past this many days: older jobs aren't shown. */
export const READ_DAYS = Number(process.env.SHOW_DAYS ?? 15) + 1;
/** Whether a job is too old for the site to show. It's then saved without its text, which takes most of the space. */
export const pastShowing = (postedAt: string) => daysSince(postedAt) > READ_DAYS - 1;
const daysSince = (iso: string) => (Date.now() - Date.parse(iso)) / 86_400_000;
export const httpsOnly = (url: unknown) => (typeof url === "string" && url.startsWith("https://") ? url : null);


const HYBRID = /\bhybrid\b/i;
/** Remote, hybrid or on-site from a board's own label, or from the location's words without one. */
export function workplaceOf(label: Workplace | null, places: string): { remote: boolean; workplace: Workplace } {
  const workplace = label ?? (HYBRID.test(places) ? "hybrid" : REMOTE.test(places) ? "remote" : "onsite");
  return { remote: workplace === "remote", workplace };
}

