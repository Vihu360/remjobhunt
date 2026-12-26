import { createHash } from "node:crypto";
import dns from "node:dns";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Router } from "express";
import sharp from "sharp";
import { prisma } from "./db.ts";
import { gate } from "./limits.ts";

/**
 * Companies' logos, sent from our own address: where they're kept says which hiring system a company uses.
 * Each is made a small picture and kept here for a while. Browsers and the network in front of the site keep
 * them far longer, as a new logo gets a new address.
 */

/** Where the site finds a company's logo, or null without one. */
export const logoPath = (slug: string, logoUrl: string | null) =>
  logoUrl && `/api/logos/${encodeURIComponent(slug)}.webp?v=${createHash("sha256").update(logoUrl).digest("hex").slice(0, 8)}`;

const SIDE = 192;
const MAX_BYTES = 5_000_000;
const KEPT = 3000;
const RETRY_MS = 10 * 60_000;

sharp.cache(false);
sharp.concurrency(1);

// Addresses inside our own network, which a logo's address must not lead to.
const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) inside.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) inside.addSubnet(net, bits, "ipv6");
export const isInside = (address: string) => inside.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");

const publicLookup: LookupFunction = (host, options, done) => {
  dns.lookup(host, { ...options, all: true }, (error, addresses) => {
    if (error) return done(error, "", 4);
    if (!addresses.length || addresses.some((a) => isInside(a.address))) return done(new Error(`${host} is not a public address`), "", 4);
    if (options.all) done(null, addresses);
    else done(null, addresses[0]!.address, addresses[0]!.family);
  });
};

/** A file on the open internet: https only, small, and in ten seconds. */
export function download(address: string, redirects = 3): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const url = new URL(address);
    // An address given as a number is never looked up, so it's checked here.
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (url.protocol !== "https:" || (isIP(host) && isInside(host))) return reject(new Error("Not a public https address"));
    const request = https.get(url, { lookup: publicLookup, signal: AbortSignal.timeout(10_000), headers: { "user-agent": "Mozilla/5.0 (compatible; RemjobHunt)", accept: "image/*" } }, (response) => {
      const { statusCode = 0, headers } = response;
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        response.resume();
        if (!redirects) return reject(new Error("Too many redirects"));
        return void Promise.resolve().then(() => download(new URL(headers.location!, url).href, redirects - 1)).then(resolve, reject);
      }
      if (statusCode !== 200) {
        response.resume();
        return reject(new Error(`Answered ${statusCode}`));
      }
      const parts: Buffer[] = [];
      let size = 0;
      response.on("data", (part: Buffer) => {
        parts.push(part);
        if ((size += part.length) > MAX_BYTES) request.destroy(new Error("Too big"));
      });
      response.on("end", () => resolve(Buffer.concat(parts)));
      response.on("error", reject);
    });
    request.on("error", reject);
  });
}

/** Any picture as a small WebP. Drawings (SVG) become pictures too, so no code in one reaches a visitor. */
export const smallPicture = (file: Buffer) =>
  sharp(file, { limitInputPixels: 40_000_000 }).resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();

const inTurn = gate(8, 300);
/** By logo address, the oldest first. Null for one that didn't load. */
const kept = new Map<string, { picture: Promise<Buffer | null> }>();

function pictureOf(logoUrl: string) {
  const hit = kept.get(logoUrl);
  if (hit) return hit.picture;
  const entry = { picture: inTurn(async () => smallPicture(await download(logoUrl))).catch(() => null) };
  if (kept.size >= KEPT) kept.delete(kept.keys().next().value!);
  kept.set(logoUrl, entry);
  void entry.picture.then((picture) => {
    if (!picture) setTimeout(() => { if (kept.get(logoUrl) === entry) kept.delete(logoUrl); }, RETRY_MS).unref();
  });
  return entry.picture;
}

export const logoRoutes = Router();

logoRoutes.get("/api/logos/:file", async (req, res) => {
  const slug = req.params.file.replace(/\.webp$/, "");
  const company = await prisma.company.findUnique({ where: { slug }, select: { logoUrl: true } });
  const picture = company?.logoUrl ? await pictureOf(company.logoUrl) : null;
  if (!picture) {
    res.status(404).set("cache-control", "public, max-age=600").end();
    return;
  }
  res.set({ "cache-control": "public, max-age=2592000, s-maxage=2592000, immutable", "content-type": "image/webp", "x-content-type-options": "nosniff" }).send(picture);
});
