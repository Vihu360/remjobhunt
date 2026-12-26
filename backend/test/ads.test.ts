import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import express, { type ErrorRequestHandler } from "express";

// A stand-in for Dodo Payments, so the tests charge nobody and need no keys.
const CUSTOMER = `cus_ad_${randomUUID().slice(0, 8)}`;
const OWNER = `ads-test-${randomUUID().slice(0, 8)}@example.com`;
const SECRET = Buffer.from("a test secret for webhooks").toString("base64");
let payments: Record<string, any>[] = [];
const checkouts: Record<string, any>[] = [];
const fake = express().use(express.json())
  .post("/customers", (_req, res) => { res.json({ customer_id: CUSTOMER }); })
  .post("/checkouts", (req, res) => { checkouts.push(req.body); res.json({ session_id: "cks_1", checkout_url: "https://test.checkout.dodopayments.com/cks_1" }); })
  .get("/payments", (req, res) => { res.json({ items: Number(req.query.page_number ?? 0) === 0 ? payments.filter((p) => p.product_cart[0].product_id === req.query.product_id) : [] }); })
  .get("/payments/:id", (req, res) => { res.json(payments.find((p) => p.payment_id === req.params.id)); })
  .listen(0);
await new Promise((resolve) => fake.once("listening", resolve));
Object.assign(process.env, {
  SITE_URL: "http://localhost:3000", DODO_PAYMENTS_BASE_URL: `http://localhost:${(fake.address() as AddressInfo).port}`,
  DODO_PAYMENTS_API_KEY: "test", DODO_PAYMENTS_WEBHOOK_KEY: `whsec_${SECRET}`, DODO_PRODUCT_AD_SLOT: "pdt_ad",
});
const { prisma } = await import("../src/db.ts");
const { AccountError } = await import("../src/accounts.ts");
const { mail } = await import("../src/email.ts");
const { adFormRoutes, adLink, adRoutes, imageType } = await import("../src/ads.ts");
const { accountRoutes } = await import("../src/account-routes.ts");
const { handleWebhook } = await import("../src/payments.ts");
const onError: ErrorRequestHandler = (error, _req, res, _next) => {
  res.status(error instanceof AccountError ? error.status : 500).json({ error: String(error.message) });
};
const site = express().use(adFormRoutes).use(express.json()).use(accountRoutes).use(adRoutes).use(onError).listen(0);
await new Promise((resolve) => (site.listening ? resolve(undefined) : site.once("listening", resolve)));
const url = (path: string) => `http://localhost:${(site.address() as AddressInfo).port}${path}`;
async function call(path: string, body?: unknown) {
  const response = await fetch(url(path), body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json() as any };
}
after(async () => {
  await prisma.ad.deleteMany({ where: { dodoCustomerId: CUSTOMER } });
  await prisma.account.deleteMany({ where: { email: { in: [OWNER, `other-${OWNER}`] } } });
  await prisma.$disconnect();
  site.close();
  fake.close();
});

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const good = { name: "Acme", description: "Tools for people who work from anywhere.", link: "acme.com", email: "ads@example.com", image: `data:image/png;base64,${PNG}` };
const payment = (change: Record<string, unknown> = {}) => ({
  payment_id: `pay_${CUSTOMER}`, product_cart: [{ product_id: "pdt_ad", quantity: 1 }], status: "succeeded", refund_status: null, customer: { customer_id: CUSTOMER }, metadata: {}, ...change,
});
async function webhook(type: string) {
  const [id, time] = [`msg_${randomUUID()}`, String(Math.floor(Date.now() / 1000))];
  const body = JSON.stringify({ type, business_id: "bus_1", timestamp: new Date().toISOString(), data: { payment_id: payments[0].payment_id } });
  const signature = createHmac("sha256", Buffer.from(SECRET, "base64")).update(`${id}.${time}.${body}`).digest("base64");
  await handleWebhook(body, { "webhook-id": id, "webhook-timestamp": time, "webhook-signature": `v1,${signature}` });
}

test("links become https, and anything but a website is refused", () => {
  assert.equal(adLink("acme.com"), "https://acme.com/");
  assert.equal(adLink("http://acme.com/x"), "https://acme.com/x");
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "localhost", "127.0.0.1", "https://user:pass@acme.com", "not a site", ""]) assert.equal(adLink(bad), null, bad);
});

test("an image is what its bytes say", () => {
  assert.equal(imageType(Buffer.from(PNG, "base64")), "image/png");
  assert.equal(imageType(Buffer.from("<svg onload=alert(1)>")), null);
});

test("an ad with something missing or wrong isn't taken", async () => {
  for (const change of [{ name: "" }, { description: "x".repeat(101) }, { link: "javascript:alert(1)" }, { email: "nope" }, { image: "" },
    { image: `data:image/png;base64,${Buffer.from("<svg></svg>").toString("base64")}` }]) {
    assert.equal((await call("/api/ads", { ...good, ...change })).status, 400, JSON.stringify(change).slice(0, 60));
  }
  assert.equal(checkouts.length, 0);
});

test("an ad can go without a website", async (t) => {
  if ((await call("/api/ads")).data.ads.length >= 4) return t.skip("every slot is taken");
  assert.equal((await call("/api/ads", { ...good, link: "" })).status, 201);
  const ad = await prisma.ad.findUnique({ where: { id: checkouts.pop()!.metadata.ad_id } });
  assert.equal(ad?.link, null);
});

test("an ad bought while signed in is listed on the account, once it's paid for", async (t) => {
  if ((await call("/api/ads")).data.ads.length >= 4) return t.skip("every slot is taken");
  const post = (path: string, body: unknown, cookie = "") => fetch(url(path), { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
  const signUp = async (who: { email: string; password: string }) => {
    let code = "";
    mail.sendCode = async (_email, sent) => { code = sent; };
    const { confirm } = await (await post("/api/account/sign-up", who)).json() as any;
    return (await post("/api/account/confirm", { ticket: confirm.ticket, code })).headers.get("set-cookie")!.split(";")[0];
  };
  const cookie = await signUp({ email: OWNER, password: "a long password" });
  const mine = async () => (await (await fetch(url("/api/account"), { headers: { cookie } })).json() as any).account.ads;
  assert.equal((await post("/api/ads", good, cookie)).status, 201);
  const id = checkouts.pop()!.metadata.ad_id;
  assert.deepEqual(await mine(), [], "not paid yet");

  await prisma.ad.update({ where: { id }, data: { paymentId: `pay_mine_${CUSTOMER}`, liveUntil: new Date(Date.now() + 60_000) } });
  const edit = (change: Record<string, unknown>, as = cookie) => post(`/api/ads/${id}/edit`, { name: "Acme 2", description: "New words", link: "", ...change }, as);
  const [before] = await mine();
  assert.equal((await edit({}, "")).status, 401, "signed out");
  const other = await signUp({ email: `other-${OWNER}`, password: "a long password" });
  assert.equal((await edit({}, other)).status, 404, "someone else's");
  for (const bad of [{ name: "" }, { link: "javascript:alert(1)" }, { image: `data:image/png;base64,${Buffer.from("<svg>").toString("base64")}` }]) assert.equal((await edit(bad)).status, 400);
  assert.equal((await mine())[0].name, "Acme", "none of those changed it");
  assert.equal((await edit({ accountId: 1, hidden: true, liveUntil: "2099-01-01" })).status, 200);
  const [edited] = await mine();
  assert.deepEqual([edited.name, edited.description, edited.link, edited.state, edited.until], ["Acme 2", "New words", null, "live", before.until], "only the words changed");
  assert.ok(edited.version > before.version);
  assert.equal((await fetch(url(`/api/ads/${id}/image`))).status, 200, "kept its image");
  await prisma.ad.update({ where: { id }, data: { hidden: true } });
  assert.equal((await edit({})).status, 404, "taken down by us");
  await edit({}).then(() => prisma.ad.update({ where: { id }, data: { hidden: false, name: "Acme" } }));

  for (const [data, state] of [
    [{ paymentId: `pay_mine_${CUSTOMER}`, liveUntil: new Date(Date.now() + 60_000) }, "live"], [{ hidden: true }, "removed"],
    [{ hidden: false, liveUntil: new Date(Date.now() - 1000) }, "ended"], [{ liveUntil: null }, "refunded"],
  ] as const) {
    await prisma.ad.update({ where: { id }, data });
    const [ad, ...others] = await mine();
    assert.deepEqual([ad.name, ad.state, others.length], ["Acme", state, 0]);
  }
});

test("one payment puts an ad up for 30 days", async (t) => {
  if ((await call("/api/ads")).data.ads.length >= 4) return t.skip("every slot is taken");
  const listed = async () => (await call("/api/ads")).data.ads.find((ad: any) => ad.id === checkouts[0].metadata.ad_id);
  const { status, data } = await call("/api/ads", good);
  assert.deepEqual([status, data.url], [201, "https://test.checkout.dodopayments.com/cks_1"]);
  assert.deepEqual(checkouts[0].product_cart, [{ product_id: "pdt_ad", quantity: 1 }]);
  const token = new URL(checkouts[0].return_url).searchParams.get("ad");
  const image = () => fetch(url(`/api/ads/${checkouts[0].metadata.ad_id}/image`));
  assert.equal(await listed(), undefined, "not paid yet");
  assert.equal((await image()).status, 404, "nor is its image public");

  payments = [payment({ status: "failed" })];
  assert.equal((await call(`/api/ads/${token}/refresh`, {})).data.live, false);
  payments = [payment({ product_cart: [{ product_id: "pdt_month", quantity: 1 }] })];
  assert.equal((await call(`/api/ads/${token}/refresh`, {})).data.live, false, "paid for something else");
  await webhook("payment.succeeded");
  assert.equal(await listed(), undefined, "nor by webhook");
  payments = [payment({ metadata: { ad_id: checkouts[0].metadata.ad_id } })];
  const paid = (await call(`/api/ads/${token}/refresh`, {})).data;
  assert.deepEqual([paid.name, paid.live], ["Acme", true]);
  assert.ok(Math.abs(Date.parse(paid.until) - Date.now() - 30 * 86_400_000) < 60_000);

  const ad = await listed();
  assert.deepEqual(Object.keys(ad).sort(), ["description", "id", "link", "name", "version"], "no email or token");
  assert.equal(ad.link, "https://acme.com/");
  const picture = await image();
  assert.deepEqual([picture.status, picture.headers.get("content-type"), picture.headers.get("x-content-type-options")], [200, "image/png", "nosniff"]);
  assert.equal((await call(`/api/ads/${ad.id}/refresh`, {})).status, 404, "the public id isn't the private link");

  await prisma.ad.update({ where: { id: ad.id }, data: { hidden: true } });
  assert.equal(await listed(), undefined, "taken down by us");
  await prisma.ad.update({ where: { id: ad.id }, data: { hidden: false } });

  await prisma.ad.update({ where: { id: ad.id }, data: { liveUntil: new Date(Date.now() - 1000) } });
  await webhook("payment.succeeded");
  assert.equal((await call(`/api/ads/${token}/refresh`, {})).data.live, false, "time's up, and the same payment doesn't buy more");
  await prisma.ad.update({ where: { id: ad.id }, data: { paymentId: null, liveUntil: null } });
  await webhook("payment.succeeded");
  assert.ok(await listed(), "up by webhook alone");
  payments[0].refund_status = "full";
  await webhook("refund.succeeded");
  assert.equal(await listed(), undefined, "refunded");
});
