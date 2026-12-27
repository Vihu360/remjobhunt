import { timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { signedIn } from "./accounts.ts";
import { AccountError } from "./errors.ts";
import { limitBy, visitorOf } from "./limits.ts";
import { isPremium } from "./premium.ts";

/**
 * Who may read the jobs and companies. The site builds its pages from this API, and it's the only one that reads
 * freely. A visitor's browser gets here through the site too (frontend/src/proxy.ts, which names them in x-visitor):
 * it may read what premium opens, within limits, and nothing in bulk.
 */

/** Reached without the site's key: the server's own check, pictures, and Dodo's webhook, which is signed. */
const OPEN = /^\/api\/(?:health$|logos\/|webhooks\/|ads\/[^/]+\/image$)/;

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** With SITE_KEY set, everything has to come through the site: Cloudflare's checks are in front of it, not of this API. */
export const throughSite: RequestHandler = (req, _res, next) => {
  const key = process.env.SITE_KEY;
  if (!key || OPEN.test(req.path) || same(req.get("x-site-key") ?? "", key)) return next();
  next(new AccountError(403, "This API is only for the RemjobHunt site. Copying its data is not allowed."));
};

/** The site itself, building a page: it names no visitor. */
const isSite = (req: Request) => !req.get("x-visitor");

/** What premium reads: lists, and single jobs and companies. */
const LISTS = /^\/api\/(?:jobs|companies|places\/[^/]+(?:\/[^/]+)?)$/;
const SINGLE = /^\/api\/(?:jobs|companies)\/[^/]+$/;

/** Each account's reading: far more than anyone job hunting needs, far less than a copy of the site. */
const DAY = 24 * 60;
const MUCH = "You’ve opened a lot of pages in a short time. Wait a while, then carry on.";
const who = async (req: Request) => {
  const account = await signedIn(req);
  return account ? `account ${account.id}` : visitorOf(req);
};
const lists = [limitBy(who, 60, 10, MUCH), limitBy(who, 200, DAY, MUCH)];
const singles = [limitBy(who, 60, 10, MUCH), limitBy(who, 400, DAY, MUCH)];
/** Saved jobs, up to 50 a request, for anyone. */
const lookups = [limitBy(visitorOf, 20, 60, MUCH), limitBy(visitorOf, 60, DAY, MUCH)];

/** Before every route that gives out jobs, companies or places. */
export const readGate: RequestHandler = async (req, res, next) => {
  if (isSite(req) || req.path === "/api/health" || req.path === "/api/subscribers") return next();
  const lookup = req.path === "/api/jobs/lookup";
  if (!lookup) {
    if (!LISTS.test(req.path) && !SINGLE.test(req.path)) throw new AccountError(403, "This isn’t open to visitors. Copying the site’s data is not allowed.");
    if (!(await isPremium(req))) throw new AccountError(403, "This comes with premium.");
  }
  for (const count of lookup ? lookups : SINGLE.test(req.path) ? singles : lists) await count(req, res);
  next();
};

/** Companies, and one company's jobs, are premium: also for the site, whose pages everyone may see. */
export async function mayReadCompanies(req: Request) {
  if (!(await isPremium(req))) throw new AccountError(403, "Companies come with premium.");
}
