import { isIPv6 } from "node:net";
import type { Request, RequestHandler, Response } from "express";
import { AccountError } from "./errors.ts";

/** What keeps one visitor, or a flood of requests, from using up the server. Counted in memory: a restart starts again. */

/**
 * The visitor's address. The site passes it on as x-visitor (frontend/src/proxy.ts): the hosts in between replace
 * the usual headers with their own. Without SITE_KEY (access.ts), someone calling the API directly can make one up, so what costs money or
 * memory also has a limit for everyone together: PER_HOUR.all in email-codes.ts, and `gate` below.
 */
export function visitorOf(req: Request) {
  const address = req.get("x-visitor")?.trim() || req.get("x-forwarded-for")?.split(",")[0].trim() || req.ip || "unknown";
  return isIPv6(address) ? network(address) : address.slice(0, 100);
}

/** An IPv6 address's first half: a home or phone has all the addresses behind it, and moves between them. */
function network(address: string) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  const [start, end] = address.toLowerCase().split("::");
  const groups = start.split(":").filter(Boolean);
  if (end !== undefined) {
    const after = end.split(":").filter(Boolean);
    while (groups.length + after.length < 8) groups.push("0");
    groups.push(...after);
  }
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/**
 * Counts requests by whoever `keyOf` says they're from, over everything it's used for: past `max` in `minutes` it
 * throws a 429 with `message` until the time is up. The first one over is written to the log.
 */
export function limitBy(keyOf: (req: Request) => string | Promise<string>, max: number, minutes: number, message: string) {
  const visitors = new Map<string, { count: number; until: number }>();
  return async (req: Request, res: Response) => {
    const key = await keyOf(req);
    const now = Date.now();
    // The oldest come first, and all last as long.
    for (const [key, entry] of visitors) {
      if (entry.until > now) break;
      visitors.delete(key);
    }
    const entry = visitors.get(key) ?? { count: 0, until: now + minutes * 60_000 };
    visitors.set(key, entry);
    if (++entry.count <= max) return;
    if (entry.count === max + 1) console.warn(`Limit: ${key} went over ${max} in ${minutes} minutes at ${req.path}`);
    res.set("retry-after", String(Math.ceil((entry.until - now) / 1000)));
    throw new AccountError(429, message);
  };
}

/** Lets each visitor make `max` requests every `minutes`, over all the routes it's put on, then answers 429 until the time is up. */
export function perVisitor(max: number, minutes: number): RequestHandler {
  const count = limitBy(visitorOf, max, minutes, "Too many tries. Wait a few minutes, then try again.");
  return async (req, res, next) => {
    await count(req, res);
    next();
  };
}

/** Runs at most `atOnce` pieces of work at a time. `waiting` more wait their turn, and the rest are turned away. */
export function gate(atOnce: number, waiting: number) {
  let running = 0;
  const queue: (() => void)[] = [];
  return async function run<T>(work: () => Promise<T>): Promise<T> {
    if (running >= atOnce) {
      if (queue.length >= waiting) throw new AccountError(503, "The site is very busy right now. Try again in a moment.");
      // Whoever finishes hands over its place, so nobody new can take it in between.
      await new Promise<void>((resolve) => queue.push(resolve));
    } else running++;
    try {
      return await work();
    } finally {
      const next = queue.shift();
      if (next) next();
      else running--;
    }
  };
}
