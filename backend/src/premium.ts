import type { Request, RequestHandler } from "express";
import { signedIn } from "./accounts.ts";
import type { Account } from "./generated/prisma/client.ts";
import { premiumSubscription } from "./payments.ts";

/**
 * Whether whoever sent the request has premium: they're signed in, with a paid subscription. The one
 * place that decides it, and only ever on the server. IS_PREMIUM=true in .env gives it to everyone, to try it.
 */
export async function isPremium(req: Request, account?: Account | null): Promise<boolean> {
  if (process.env.IS_PREMIUM === "true") return true;
  const who = account === undefined ? await signedIn(req) : account;
  return who !== null && (await premiumSubscription(who.id)) !== null;
}

/** Fields of the API's answers that only premium gets, wherever they appear. Add a name to make it premium. */
export const PREMIUM_FIELDS: ReadonlySet<string> = new Set(["applyUrl", "fullDescription", "founders", "founderPosts", "website", "careersUrl", "companyRoles", "hiring"]);

/** Web addresses written into a description lead to the same places, so free text goes out without them. */
const withoutLinks = (text: string) => text.replace(/(?:https?:\/\/|www\.)[^\s<>"')\]]*[^\s<>"')\].,;:!?…]/gi, "(link in premium)");

const hasContent = (value: unknown) => value != null && !(Array.isArray(value) && value.length === 0);

/**
 * A copy with every premium field set to null, at any depth, and no web addresses in descriptions. An object that had something to hide says
 * which in `locked`, so the site can mention it without being sent it.
 */
export function withoutPremium(data: unknown): unknown {
  if (Array.isArray(data)) return data.map(withoutPremium);
  if (data === null || typeof data !== "object" || Object.getPrototypeOf(data) !== Object.prototype) return data;
  const locked: string[] = [];
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (PREMIUM_FIELDS.has(key)) {
      copy[key] = null;
      if (hasContent(value)) locked.push(key);
    } else if (key === "description" && typeof value === "string") copy[key] = withoutLinks(value);
    else if (key === "description" && Array.isArray(value)) copy[key] = value.map((line) => (typeof line === "string" ? withoutLinks(line) : withoutPremium(line)));
    else copy[key] = withoutPremium(value);
  }
  return locked.length ? { ...copy, locked } : copy;
}

/** Puts every JSON answer through the check, so a new route can't send a premium field by accident. */
export const premiumGate: RequestHandler = async (req, res, next) => {
  const premium = await isPremium(req);
  const send = res.json.bind(res);
  res.json = (body) => send(premium ? body : withoutPremium(body));
  // Answers differ from person to person, so nothing may keep them, in between or in a browser others use.
  res.set("cache-control", "private, no-store");
  res.vary("cookie");
  next();
};
