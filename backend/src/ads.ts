import type DodoPayments from "dodopayments";
import express, { Router } from "express";
import { z } from "zod";
import { AccountError, signedIn, SITE_URL } from "./accounts.ts";
import { prisma } from "./db.ts";
import type { Ad } from "./generated/prisma/client.ts";
import { tellSite } from "./site.ts";
import { perVisitor } from "./limits.ts";
import { dodo } from "./payments.ts";

/**
 * Brand ads on the jobs page. Anyone can fill one in; it goes live when Dodo says it's paid for, and
 * comes down by itself AD_DAYS later, or on a full refund. One payment, nothing renews. Set `hidden` on a row (npm run db:studio) to take an ad down.
 */

/** US dollars, paid once. Dodo charges the price on its product: `npm run dodo:setup` makes it from this. */
export const AD_PRICE = 45;
/** How long a payment keeps an ad up. */
export const AD_DAYS = 30;
export const AD_SLOTS = 4;
export const AD_PRODUCT_ENV = "DODO_PRODUCT_AD_SLOT";
const product = () => process.env[AD_PRODUCT_ENV] || null;
export const adsReady = () => Boolean(process.env.DODO_PAYMENTS_API_KEY) && product() !== null;

const MAX_IMAGE_BYTES = 300_000;
/** Ads filled in but never paid for are deleted after this. Dodo's checkout pages last a day. */
const DRAFT_DAYS = 2;
/** New unpaid ads an hour, from everyone: enough for real ones, few enough that a script can't fill the database. */
const MAX_DRAFTS_AN_HOUR = 40;

/** The image type its first bytes say it is, whatever it claims. No SVG: it can carry scripts. */
export function imageType(bytes: Uint8Array) {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/** "acme.com" or "http://acme.com/x" as an https address. Null for anything else, or with a login in it. */
export function adLink(text: string) {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text.replace(/^http:/i, "https:") : `https://${text}`);
    return url.protocol === "https:" && /\.[a-z][a-z0-9-]+$/i.test(url.hostname) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

const line = (max: number) => z.string().transform((v) => v.replace(/\s+/g, " ").trim()).pipe(z.string().min(2).max(max));
const newAd = z.object({
  name: line(40),
  description: line(60),
  /** Optional: empty means the ad isn't a link. */
  link: z.string().trim().max(300).transform((v, context) => v === "" ? null : adLink(v) ?? (context.addIssue("Not a web address"), z.NEVER)),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  /** A data: address, as the browser makes it. */
  image: z.string().regex(/^data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+$/),
});
/** What its owner can change. Without an image, it keeps the one it has. */
const editedAd = newAd.omit({ email: true }).extend({ image: newAd.shape.image.optional() });
const PROBLEMS: Record<string, string> = {
  name: "Enter your brand’s name, up to 40 characters.",
  description: "Describe your brand in up to 60 characters.",
  link: "Enter your website like yourbrand.com, or leave it empty.",
  email: "Enter a full email address, like name@example.com.",
  image: "Add a PNG, JPG or WebP image.",
};

/** `version` goes in the image's address, so an edited one isn't taken from the browser's cache. */
const publicAd = ({ id, name, description, link, updatedAt }: Pick<Ad, "id" | "name" | "description" | "link" | "updatedAt">) =>
  ({ id, name, description, link, version: updatedAt.getTime() });

async function liveAds() {
  const ads = await prisma.ad.findMany({ where: { hidden: false, liveUntil: { gt: new Date() } }, omit: { image: true }, orderBy: { createdAt: "asc" } });
  return ads.map(publicAd);
}

const isLive = (ad: { liveUntil: Date | null }) => ad.liveUntil !== null && ad.liveUntil.getTime() > Date.now();

/** The ads an account has paid for, newest first, as its owner sees them. */
export async function adsOf(accountId: bigint) {
  const ads = await prisma.ad.findMany({ where: { accountId, paymentId: { not: null } }, omit: { image: true }, orderBy: { createdAt: "desc" } });
  return ads.map((ad) => ({
    ...publicAd(ad), until: ad.liveUntil,
    state: ad.hidden ? "removed" : !ad.liveUntil ? "refunded" : isLive(ad) ? "live" : "ended",
  }));
}

type AdPayment = Pick<DodoPayments.Payment, "payment_id" | "status" | "refund_status" | "metadata"> & { customer: Pick<DodoPayments.Payment["customer"], "customer_id"> };

/** Puts an ad up for a payment Dodo says went through, once however often it's told, or takes it down for a full refund. */
async function saveAdPayment(p: AdPayment) {
  if (p.refund_status === "full") {
    await prisma.ad.updateMany({ where: { paymentId: p.payment_id }, data: { liveUntil: null } });
    await tellSite("ads");
    return;
  }
  if (p.status !== "succeeded" || await prisma.ad.count({ where: { paymentId: p.payment_id } })) return;
  const noted = p.metadata?.ad_id;
  const ad = noted
    ? z.uuid().safeParse(noted).success ? { id: String(noted) } : null
    // Without our note on it: the customer's latest ad still to be paid for.
    : await prisma.ad.findFirst({ where: { dodoCustomerId: p.customer.customer_id, paymentId: null }, orderBy: { createdAt: "desc" }, select: { id: true } });
  if (!ad) return;
  // Only an unpaid ad: the webhook and the advertiser's return can both get here at once.
  await prisma.ad.updateMany({
    where: { id: ad.id, paymentId: null },
    data: { paymentId: p.payment_id, liveUntil: new Date(Date.now() + AD_DAYS * 86_400_000) },
  });
  await tellSite("ads");
}

/** For the webhook: reads a payment from Dodo, and leaves it alone unless it's for an ad. */
export async function refreshAdPayment(paymentId: string) {
  if (!adsReady()) return;
  const payment = await dodo().payments.retrieve(paymentId);
  if (payment.product_cart?.some((item) => item.product_id === product())) await saveAdPayment(payment);
}

async function adByToken(token: string) {
  const ad = z.uuid().safeParse(token).success ? await prisma.ad.findUnique({ where: { token }, omit: { image: true } }) : null;
  if (!ad) throw new AccountError(404, "We can’t find this ad.");
  return ad;
}

function parse<T>(schema: z.ZodType<T>, body: unknown) {
  const result = schema.safeParse(body);
  if (!result.success) throw new AccountError(400, PROBLEMS[String(result.error.issues[0].path[0])] ?? "Fill in every field.");
  return result.data;
}

function readImage(dataUrl: string) {
  const image = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const type = imageType(image);
  if (!type) throw new AccountError(400, PROBLEMS.image);
  if (image.length > MAX_IMAGE_BYTES) throw new AccountError(400, "That image is too large. Use one under 300 KB.");
  return { image, imageType: type };
}

/** Filling in and editing an ad. These carry an image, so they go before the site's express.json(), which takes 10 KB. */
export const adFormRoutes = Router();

// Limited before the image is read.
adFormRoutes.post("/api/ads", perVisitor(15, 60), express.json({ limit: "500kb" }), async (req, res) => {
  const { image, ...ad } = parse(newAd, req.body);
  const picture = readImage(image);
  if (!adsReady()) throw new AccountError(503, "Payments aren’t open yet. Check back soon.");
  if ((await liveAds()).length >= AD_SLOTS) throw new AccountError(409, "Every ad slot is taken right now. Check back soon.");

  await prisma.ad.deleteMany({ where: { paymentId: null, createdAt: { lt: new Date(Date.now() - DRAFT_DAYS * 86_400_000) } } });
  const recent = await prisma.ad.count({ where: { paymentId: null, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
  if (recent >= MAX_DRAFTS_AN_HOUR) throw new AccountError(429, "We’re getting a lot of ads right now. Try again in an hour.");

  const account = await signedIn(req);
  const { customer_id } = await dodo().customers.create({ email: ad.email, name: ad.name });
  const saved = await prisma.ad.create({ data: { ...ad, accountId: account?.id, ...picture, dodoCustomerId: customer_id }, omit: { image: true } });
  const back = new URL("/jobs", SITE_URL);
  const done = new URL(back);
  done.searchParams.set("ad", saved.token);
  const session = await dodo().checkoutSessions.create({
    product_cart: [{ product_id: product()!, quantity: 1 }],
    customer: { customer_id },
    return_url: done.href,
    cancel_url: back.href,
    metadata: { ad_id: saved.id },
  });
  if (!session.checkout_url) throw new Error("Dodo Payments gave no checkout page.");
  res.status(201).json({ url: session.checkout_url });
});

/** Only for the account that bought it, and only while it's up. */
adFormRoutes.post("/api/ads/:id/edit", express.json({ limit: "500kb" }), async (req, res) => {
  const account = await signedIn(req);
  if (!account) throw new AccountError(401, "Sign in first.");
  const { image, ...changes } = parse(editedAd, req.body);
  const picture = image ? readImage(image) : {};
  const { count } = z.uuid().safeParse(req.params.id).success
    ? await prisma.ad.updateMany({ where: { id: req.params.id, accountId: account.id, hidden: false, liveUntil: { gt: new Date() } }, data: { ...changes, ...picture } })
    : { count: 0 };
  if (!count) throw new AccountError(404, "This ad isn’t live any more, so it can’t be changed.");
  await tellSite("ads");
  res.json({ ok: true });
});

export const adRoutes = Router();

adRoutes.get("/api/ads", async (_req, res) => {
  res.json({ ads: await liveAds(), slots: AD_SLOTS, price: AD_PRICE, days: AD_DAYS, ready: adsReady() });
});

/** A live ad's image. Unpaid and hidden ones aren't served: nothing unpaid is public. */
adRoutes.get("/api/ads/:id/image", async (req, res) => {
  const ad = z.uuid().safeParse(req.params.id).success ? await prisma.ad.findUnique({ where: { id: req.params.id } }) : null;
  if (!ad || ad.hidden || !isLive(ad)) throw new AccountError(404, "Not found");
  res.set({ "content-type": ad.imageType, "x-content-type-options": "nosniff", "cache-control": "public, max-age=3600" });
  res.send(Buffer.from(ad.image));
});

adRoutes.post("/api/ads/:token/refresh", perVisitor(60, 15));
/** Where an ad stands, asking Dodo first: right after paying, its webhook may not have come yet. */
adRoutes.post("/api/ads/:token/refresh", async (req, res) => {
  let ad = await adByToken(req.params.token);
  if (!isLive(ad) && ad.dodoCustomerId && adsReady()) {
    for await (const p of dodo().payments.list({ customer_id: ad.dodoCustomerId, product_id: product()! })) await saveAdPayment(p);
    ad = await adByToken(req.params.token);
  }
  res.json({ name: ad.name, live: isLive(ad) && !ad.hidden, until: ad.liveUntil });
});
