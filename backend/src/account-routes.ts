import express, { Router, type Request } from "express";
import { z } from "zod";
import { AccountError, endSession, signedIn, signIn, signUp, startSession } from "./accounts.ts";
import { resendCode, sendCode, useCode } from "./email-codes.ts";
import type { Account } from "./generated/prisma/client.ts";
import { accountView, BadSignature, handleWebhook, paymentsReady, PLANS, refreshSubscriptions, setRenewal, startCheckout } from "./payments.ts";
import { perVisitor, visitorOf } from "./limits.ts";
import { isPremium } from "./premium.ts";
import { savedJobIds, saveJobs, unsaveJob } from "./saved.ts";

/** Dodo's webhook. Its signature covers the exact bytes sent, so this goes before express.json(). */
export const webhookRoute = Router().post("/api/webhooks/dodo", express.raw({ type: "application/json", limit: "1mb" }), async (req, res) => {
  const header = (name: string) => req.get(name) ?? "";
  try {
    await handleWebhook(Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "", {
      "webhook-id": header("webhook-id"), "webhook-signature": header("webhook-signature"), "webhook-timestamp": header("webhook-timestamp"),
    });
  } catch (error) {
    if (!(error instanceof BadSignature)) throw error;
    res.status(401).json({ error: "Bad signature" });
    return;
  }
  res.json({ received: true });
});

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const newAccount = z.object({ email, password: z.string().min(8).max(200) });
const credentials = z.object({ email, password: z.string().min(1).max(200) });
const ticket = z.string().regex(/^[0-9a-f]{64}$/);
/** Pasted with a space in the middle, it's still the code. */
const confirmation = z.object({ ticket, code: z.string().max(20).transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)) });
const checkout = z.object({
  plan: z.enum(PLANS.map((p) => p.id)),
  /** A page of this site: one slash first, so it can't name another site. */
  returnTo: z.string().max(1000).regex(/^\/(?![/\\])[^\\\s]*$/).default("/jobs"),
});

/** Up to 50 jobs by public id: "greenhouse-gitlab-8985068002". */
export const jobIds = z.object({ ids: z.array(z.string().min(1).max(300)).min(1).max(50) });

const plans = PLANS.map(({ id, label, price, renews, recommended }) => ({ id, label, price, renews, recommended }));

async function mustBeSignedIn(req: Request) {
  const account = await signedIn(req);
  if (!account) throw new AccountError(401, "Sign in first.");
  return account;
}

/** Premium, on an account to keep things on. */
async function mustHavePremium(req: Request) {
  const account = await mustBeSignedIn(req);
  if (!(await isPremium(req, account))) throw new AccountError(403, "This comes with premium.");
  return account;
}

/** The answer of every account route: who's signed in, whether they have premium, their saved jobs' ids, and what's on sale. */
async function me(req: Request, account: Account | null) {
  const [view, premium, savedJobs] = await Promise.all([
    account && accountView(account), isPremium(req, account),
    // Saving a job is premium. What's already saved shows either way.
    account ? savedJobIds(account.id) : [],
  ]);
  return { account: view, premium, savedJobs, plans, paymentsReady: paymentsReady() };
}

export const accountRoutes = Router();

// Passwords and codes: enough for someone who keeps mistyping, or a few people behind one address.
accountRoutes.post(["sign-up", "sign-in", "confirm", "resend"].map((step) => `/api/account/${step}`), perVisitor(40, 15));
// Each asks Dodo.
accountRoutes.post(["/api/account/refresh", "/api/account/renewal", "/api/checkout"], perVisitor(60, 15));

accountRoutes.get("/api/account", async (req, res) => {
  res.json(await me(req, await signedIn(req)));
});

accountRoutes.post("/api/account/sign-up", async (req, res) => {
  const body = newAccount.safeParse(req.body);
  if (!body.success) {
    const badEmail = body.error.issues.some((i) => i.path[0] === "email");
    throw new AccountError(400, badEmail ? "Enter a full email address, like name@example.com." : "Use a password of at least 8 characters.");
  }
  const passwordHash = await signUp(body.data.email, body.data.password);
  // The account is made once the code comes back.
  res.status(202).json({ confirm: { email: body.data.email, ticket: await sendCode({ email: body.data.email, passwordHash, visitor: visitorOf(req) }) } });
});

/** The code from the email, with the ticket the sign-up or sign-in answered with. */
accountRoutes.post("/api/account/confirm", async (req, res) => {
  const body = confirmation.safeParse(req.body);
  if (!body.success) throw new AccountError(400, "Enter the 6-digit code from the email.");
  const account = await useCode(body.data.ticket, body.data.code);
  await startSession(res, account);
  res.json(await me(req, account));
});

accountRoutes.post("/api/account/resend", async (req, res) => {
  const body = z.object({ ticket }).safeParse(req.body);
  if (!body.success) throw new AccountError(400, "This took too long. Start again.");
  await resendCode(body.data.ticket, visitorOf(req));
  res.status(202).json({ ok: true });
});

accountRoutes.post("/api/account/sign-in", async (req, res) => {
  const body = credentials.safeParse(req.body);
  if (!body.success) throw new AccountError(400, "Enter your email and password.");
  const account = await signIn(body.data.email, body.data.password);
  if (!account.emailVerifiedAt) {
    res.status(202).json({ confirm: { email: account.email, ticket: await sendCode({ email: account.email, passwordHash: null, visitor: visitorOf(req) }) } });
    return;
  }
  await startSession(res, account);
  res.json(await me(req, account));
});

accountRoutes.post("/api/account/sign-out", async (req, res) => {
  await endSession(req, res);
  res.json(await me(req, null));
});

/** Checks with Dodo for a payment just made. */
accountRoutes.post("/api/account/refresh", async (req, res) => {
  const account = await mustBeSignedIn(req);
  await refreshSubscriptions(account);
  res.json(await me(req, account));
});

accountRoutes.post("/api/account/renewal", async (req, res) => {
  const account = await mustBeSignedIn(req);
  const body = z.object({ renew: z.boolean() }).safeParse(req.body);
  if (!body.success) throw new AccountError(400, "Say whether to renew.");
  await setRenewal(account, body.data.renew);
  res.json(await me(req, account));
});

accountRoutes.post("/api/saved-jobs", async (req, res) => {
  const account = await mustHavePremium(req);
  const body = jobIds.safeParse(req.body);
  if (!body.success) throw new AccountError(400, "Send up to 50 job ids.");
  await saveJobs(account, body.data.ids);
  res.json({ ok: true });
});

accountRoutes.delete("/api/saved-jobs/:id", async (req, res) => {
  await unsaveJob(await mustBeSignedIn(req), req.params.id);
  res.json({ ok: true });
});

accountRoutes.post("/api/checkout", async (req, res) => {
  const account = await mustBeSignedIn(req);
  const body = checkout.safeParse(req.body);
  if (!body.success) throw new AccountError(400, "Pick one of the plans.");
  res.json({ url: await startCheckout(account, body.data.plan, body.data.returnTo) });
});
