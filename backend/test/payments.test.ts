import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import express, { type ErrorRequestHandler } from "express";

// A stand-in for Dodo Payments, so the tests charge nobody and need no keys.
const SECRET = Buffer.from("a test secret for webhooks").toString("base64");
const run = randomUUID().slice(0, 8);
const CUSTOMER = `cus_test_${run}`;
const subscriptions = new Map<string, Record<string, unknown>>();
const checkouts: Record<string, any>[] = [];
const subscription = (id: string, change: Record<string, unknown> = {}) => ({
  subscription_id: id, product_id: "pdt_month", status: "active", created_at: new Date().toISOString(),
  next_billing_date: new Date(Date.now() + 30 * 86_400_000).toISOString(), cancel_at_next_billing_date: false,
  customer: { customer_id: CUSTOMER, email: "x@example.com", name: "x", metadata: {} }, ...change,
});
const fake = express().use(express.json())
  .post("/customers", (_req, res) => { res.json({ customer_id: CUSTOMER }); })
  .post("/checkouts", (req, res) => { checkouts.push(req.body); res.json({ session_id: "cks_1", checkout_url: "https://test.checkout.dodopayments.com/cks_1" }); })
  .get("/subscriptions", (req, res) => { res.json({ items: Number(req.query.page_number ?? 0) === 0 ? [...subscriptions.values()] : [] }); })
  .get("/subscriptions/:id", (req, res) => { res.json(subscriptions.get(req.params.id)); })
  .patch("/subscriptions/:id", (req, res) => {
    subscriptions.set(req.params.id, { ...subscriptions.get(req.params.id), ...req.body });
    res.json(subscriptions.get(req.params.id));
  })
  .listen(0);
await new Promise((resolve) => fake.once("listening", resolve));

Object.assign(process.env, {
  IS_PREMIUM: "", SITE_URL: "http://localhost:3000", DODO_PAYMENTS_BASE_URL: `http://localhost:${(fake.address() as AddressInfo).port}`,
  DODO_PAYMENTS_API_KEY: "test", DODO_PAYMENTS_WEBHOOK_KEY: `whsec_${SECRET}`,
  DODO_PRODUCT_2_WEEKS: "pdt_weeks", DODO_PRODUCT_1_MONTH: "pdt_month", DODO_PRODUCT_3_MONTHS: "pdt_quarter",
});
const { prisma } = await import("../src/db.ts");
const { accountRoutes, webhookRoute } = await import("../src/account-routes.ts");
const { AccountError } = await import("../src/accounts.ts");
const { mail } = await import("../src/email.ts");
const { givesPremium } = await import("../src/payments.ts");
const { premiumGate } = await import("../src/premium.ts");
const { companySlug, saveBoardJobs } = await import("../src/import/save.ts");
const COMPANY = "Zz Payments Test Company";
const { jobAddress } = await import("../src/job-address.ts");

const onError: ErrorRequestHandler = (error, _req, res, _next) => {
  res.status(error instanceof AccountError ? error.status : 500).json({ error: String(error.message) });
};
const site = express().use(webhookRoute).use(express.json()).use(premiumGate).use(accountRoutes)
  .get("/job", (_req, res) => { res.json({ applyUrl: "https://acme.com/apply" }); }).use(onError).listen(0);
let code = "";
mail.sendCode = async (_email, sent) => { code = sent; };
const email = `test-${run}@example.com`;
let cookie = "";

async function call(path: string, body?: unknown, headers: Record<string, string> = { cookie }, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(`http://localhost:${(site.address() as AddressInfo).port}${path}`, {
    method, headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, setCookie: response.headers.get("set-cookie") ?? "", data: await response.json() as any };
}
function webhook(type: string, id: string, secret = SECRET) {
  const body = JSON.stringify({ business_id: "bus", type, timestamp: new Date().toISOString(), data: { payload_type: "Subscription", subscription_id: id } });
  const [messageId, time] = [randomUUID(), String(Math.floor(Date.now() / 1000))];
  const signature = createHmac("sha256", Buffer.from(secret, "base64")).update(`${messageId}.${time}.${body}`).digest("base64");
  return call("/api/webhooks/dodo", body, { "webhook-id": messageId, "webhook-timestamp": time, "webhook-signature": `v1,${signature}` });
}

before(() => new Promise((resolve) => { if (site.listening) resolve(undefined); else site.once("listening", resolve); }));
after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(COMPANY) } });
  await prisma.account.deleteMany({ where: { email } });
  await prisma.emailCode.deleteMany({ where: { email } });
  await prisma.$disconnect();
  site.close();
  fake.close();
});

test("signing up starts a session, with no premium yet", async () => {
  assert.equal((await call("/api/checkout", { plan: "1-month" })).status, 401);
  assert.equal((await call("/api/account/sign-up", { email, password: "short" })).status, 400);
  const { confirm } = (await call("/api/account/sign-up", { email: email.toUpperCase(), password: "correct horse" })).data;
  const { status, setCookie, data } = await call("/api/account/confirm", { ticket: confirm.ticket, code });
  assert.equal(status, 200);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.deepEqual([data.account.email, data.premium], [email, false]);
  cookie = setCookie.split(";")[0];
  assert.equal((await call("/api/account/sign-up", { email, password: "another one" })).status, 409);
  assert.equal((await call("/job")).data.applyUrl, null);
  assert.equal((await call("/api/saved-jobs", { ids: ["x"] })).status, 403, "saving is premium");
});

test("checkout sends the plan picked, and only comes back to this site", async () => {
  const { data } = await call("/api/checkout", { plan: "1-month", returnTo: "/jobs/abc?x=1" });
  assert.equal(data.url, "https://test.checkout.dodopayments.com/cks_1");
  assert.deepEqual(checkouts[0].product_cart, [{ product_id: "pdt_month", quantity: 1 }]);
  assert.equal(checkouts[0].return_url, "http://localhost:3000/jobs/abc?x=1&checkout=done");
  for (const returnTo of ["https://evil.com", "//evil.com", "/\\evil.com"]) assert.equal((await call("/api/checkout", { plan: "1-month", returnTo })).status, 400);
  assert.equal((await call("/api/checkout", { plan: "free" })).status, 400);
  assert.equal((await call("/job")).data.applyUrl, null, "starting a checkout gives nothing");
});

test("only a signed webhook for a paid subscription unlocks premium", async () => {
  subscriptions.set("sub_1", subscription(`sub_1`, { status: "pending" }));
  assert.equal((await webhook("subscription.active", "sub_1")).status, 200);
  assert.equal((await call("/job")).data.applyUrl, null, "Dodo says it's still pending");
  subscriptions.set("sub_1", subscription("sub_1"));
  assert.equal((await webhook("subscription.active", "sub_1", Buffer.from("not the secret").toString("base64"))).status, 401);
  assert.equal((await call("/job")).data.applyUrl, null);
  assert.equal((await webhook("subscription.active", "sub_1")).status, 200);
  assert.equal((await call("/job")).data.applyUrl, "https://acme.com/apply");
  assert.equal((await call("/job", undefined, {})).data.applyUrl, null, "someone signed out");
  assert.equal((await call("/api/checkout", { plan: "3-months" })).status, 409, "no paying twice");
});

test("saved jobs are kept on the account, in order, for its owner only", async () => {
  // Jobs of its own: other tests remove theirs while this runs.
  await saveBoardJobs({ name: COMPANY, ats: "ycombinator", token: "zz-payments" }, "ycombinator", ["a", "b"].map((id) => ({
    id: `ycombinator-zz-payments-${id}`, title: `Role ${id}`, company: COMPANY, source: "ycombinator" as const, category: "engineering" as const, type: null, salary: null,
    hiresIn: "Remote", applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(), teamZone: null, coreHours: null, description: [],
  })));
  const jobs = await prisma.job.findMany({ where: { companyName: COMPANY }, orderBy: { id: "asc" } });
  const [a, b] = jobs.map(jobAddress);
  const saved = async () => (await call("/api/account")).data.savedJobs;
  assert.equal((await call("/api/saved-jobs", { ids: [a] }, {})).status, 401);
  assert.equal((await call("/api/saved-jobs", { ids: [b, a, "no-such-job"] })).status, 200);
  await call("/api/saved-jobs", { ids: [a] });
  assert.deepEqual(await saved(), [b, a]);
  assert.deepEqual((await call("/api/account", undefined, {})).data.savedJobs, []);
  assert.equal((await call(`/api/saved-jobs/${encodeURIComponent(b)}`, undefined, {}, "DELETE")).status, 401);
  await call(`/api/saved-jobs/${encodeURIComponent(b)}`, undefined, { cookie }, "DELETE");
  assert.deepEqual(await saved(), [a]);
});

test("renewal turns off and on, and premium ends with the subscription", async () => {
  const off = await call("/api/account/renewal", { renew: false });
  assert.deepEqual([off.data.premium, off.data.account.subscription.renews], [true, false]);
  assert.equal((await call("/api/account/renewal", { renew: true })).data.account.subscription.renews, true);
  subscriptions.set("sub_1", subscription("sub_1", { status: "cancelled" }));
  await webhook("subscription.cancelled", "sub_1");
  const { savedJobs } = (await call("/api/account")).data;
  assert.equal(savedJobs.length, await prisma.savedJob.count({ where: { account: { email } } }), "what was saved still shows");
  assert.equal((await call("/api/saved-jobs", { ids: ["x"] })).status, 403, "but saving more needs premium");
  assert.equal((await call("/api/saved-jobs/x", undefined, { cookie }, "DELETE")).status, 200, "and removing doesn't");
  assert.equal((await call("/job")).data.applyUrl, null);
});

test("coming back from checkout works without a webhook, and other products don't count", async () => {
  subscriptions.clear();
  subscriptions.set("sub_2", subscription("sub_2", { product_id: "pdt_something_else" }));
  assert.equal((await call("/api/account/refresh", {})).data.premium, false);
  subscriptions.set("sub_3", subscription("sub_3", { product_id: "pdt_weeks" }));
  const { data } = await call("/api/account/refresh", {});
  assert.deepEqual([data.premium, data.account.subscription.plan], [true, "2-weeks"]);
});

test("signing out ends the session, and signing in needs the right password", async () => {
  await call("/api/account/sign-out", {});
  assert.equal((await call("/job")).data.applyUrl, null, "the old cookie is dead");
  assert.equal((await call("/api/account/sign-in", { email, password: "wrong" })).status, 401);
  assert.equal((await call("/api/account/sign-in", { email, password: "correct horse" })).data.premium, true);
  for (let i = 0; i < 10; i++) await call("/api/account/sign-in", { email, password: "wrong" });
  assert.equal((await call("/api/account/sign-in", { email, password: "correct horse" })).status, 429);
});

test("which subscriptions give premium", () => {
  const days = (n: number) => new Date(Date.now() + n * 86_400_000);
  assert.ok(givesPremium({ status: "active", nextBillingAt: days(5) }));
  assert.ok(givesPremium({ status: "active", nextBillingAt: days(-1) }), "the renewal's news may be late");
  assert.ok(!givesPremium({ status: "active", nextBillingAt: days(-4) }));
  for (const status of ["pending", "on_hold", "paused", "cancelled", "failed", "expired"]) assert.ok(!givesPremium({ status, nextBillingAt: days(5) }), status);
});
