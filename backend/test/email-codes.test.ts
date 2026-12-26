import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { after, afterEach, test } from "node:test";
import express, { type ErrorRequestHandler } from "express";

Object.assign(process.env, { IS_PREMIUM: "", SITE_URL: "http://localhost:3000" });
const { prisma } = await import("../src/db.ts");
const { accountRoutes } = await import("../src/account-routes.ts");
const { AccountError, signUp } = await import("../src/accounts.ts");
const { mail } = await import("../src/email.ts");

// Runs against the database in DATABASE_URL, with made-up addresses that it removes afterwards. Nothing is emailed.
const run = randomUUID().slice(0, 8);
const sent: { email: string; code: string }[] = [];
const keep = async (email: string, code: string) => { sent.push({ email, code }); };
const realSend = mail.sendCode;
mail.sendCode = keep;
const onError: ErrorRequestHandler = (error, _req, res, _next) => { res.status(error instanceof AccountError ? error.status : 500).json({ error: String(error.message) }); };
const site = express().use(express.json()).use(accountRoutes).use(onError).listen(0);
await new Promise((resolve) => (site.listening ? resolve(null) : site.once("listening", resolve)));

let visitor = 0;
async function call(path: string, body: unknown, from = `visitor-${run}-${visitor++}`) {
  const response = await fetch(`http://localhost:${(site.address() as AddressInfo).port}/api/account/${path}`, {
    method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": from }, body: JSON.stringify(body),
  });
  return { status: response.status, cookie: response.headers.get("set-cookie"), data: await response.json() as any };
}
const address = (name: string) => `${name}-${run}@example.com`;
const start = async (email: string, password = "correct horse") => ({ ticket: (await call("sign-up", { email, password })).data.confirm.ticket as string, code: sent.at(-1)!.code });
const other = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
const age = (email: string, minutes: number) => prisma.emailCode.updateMany({ where: { email }, data: { createdAt: new Date(Date.now() - minutes * 60_000) } });

afterEach(() => { mail.sendCode = keep; });
after(async () => {
  await prisma.account.deleteMany({ where: { email: { endsWith: `-${run}@example.com` } } });
  await prisma.emailCode.deleteMany({ where: { email: { endsWith: `-${run}@example.com` } } });
  await prisma.$disconnect();
  site.close();
});

test("an account is made only once the code is entered, and a code works once", async () => {
  const email = address("new");
  const first = await call("sign-up", { email, password: "correct horse" });
  assert.deepEqual([first.status, first.cookie, first.data.confirm.email], [202, null, email]);
  assert.match(sent.at(-1)!.code, /^\d{6}$/);
  const { ticket } = first.data.confirm;
  const { code } = sent.at(-1)!;
  assert.equal(await prisma.account.count({ where: { email } }), 0);
  assert.equal((await call("confirm", { ticket, code: other(code) })).status, 400);
  const done = await call("confirm", { ticket, code: `${code.slice(0, 3)} ${code.slice(3)}` });
  assert.deepEqual([done.status, done.data.account.email], [200, email]);
  assert.ok(done.cookie);
  assert.equal((await call("confirm", { ticket, code })).status, 400, "used already");
  assert.equal((await call("sign-in", { email, password: "correct horse" })).status, 200, "no code the next time");
  assert.equal((await call("sign-up", { email, password: "correct horse" })).status, 409);
});

test("a code only finishes the sign-up it was sent for", async () => {
  const email = address("victim");
  const mine = await start(email, "my own password");
  const theirs = await start(email, "the attacker's password");
  assert.equal((await call("confirm", { ticket: mine.ticket, code: theirs.code })).status, 400);
  assert.equal((await call("confirm", { ticket: mine.ticket, code: mine.code })).status, 200);
  assert.equal((await call("confirm", { ticket: theirs.ticket, code: theirs.code })).status, 409);
  assert.equal((await call("sign-in", { email, password: "my own password" })).status, 200);
});

test("five wrong codes, even sent at once, and the right one no longer works", async () => {
  const { ticket, code } = await start(address("guess"));
  const guesses = await Promise.all(Array.from({ length: 8 }, () => call("confirm", { ticket, code: other(code) })));
  assert.equal(guesses.filter((g) => g.status === 400).length, 5);
  assert.equal((await call("confirm", { ticket, code })).status, 429);
});

test("codes expire, and a new one replaces the old after a minute", async () => {
  const email = address("late");
  const { ticket, code } = await start(email);
  assert.equal((await call("resend", { ticket })).status, 429);
  await age(email, 11);
  assert.equal((await call("confirm", { ticket, code })).status, 400);
  assert.equal((await call("resend", { ticket })).status, 202);
  const fresh = sent.at(-1)!.code;
  if (fresh !== code) assert.equal((await call("confirm", { ticket, code })).status, 400);
  assert.equal((await call("confirm", { ticket, code: fresh })).status, 200);
});

test("one address and one visitor get only so many codes an hour", async () => {
  const email = address("many");
  const statuses = await Promise.all(Array.from({ length: 7 }, () => call("sign-up", { email, password: "correct horse" })));
  assert.equal(statuses.filter((r) => r.status === 202).length, 5);
  const one = `one-visitor-${run}`;
  const theirs = [];
  for (let i = 0; i < 21; i++) theirs.push((await call("sign-up", { email: address(`visit${i}`), password: "correct horse" }, one)).status);
  assert.deepEqual([theirs.filter((s) => s === 202).length, theirs[20]], [20, 429]);
});

test("an account from before codes is asked for one at its next sign-in", async () => {
  const email = address("before");
  await prisma.account.create({ data: { email, passwordHash: await signUp(email, "correct horse") } });
  assert.equal((await call("sign-in", { email, password: "wrong horse" })).status, 401);
  const { status, cookie, data } = await call("sign-in", { email, password: "correct horse" });
  assert.deepEqual([status, cookie], [202, null]);
  assert.equal((await call("confirm", { ticket: data.confirm.ticket, code: sent.at(-1)!.code })).status, 200);
  assert.equal((await call("sign-in", { email, password: "correct horse" })).status, 200);
});

test("an email that can't be sent says so and doesn't count", async () => {
  const email = address("down");
  mail.sendCode = async () => { throw new AccountError(502, "We couldn’t send your code."); };
  assert.equal((await call("sign-up", { email, password: "correct horse" })).status, 502);
  assert.equal(await prisma.emailCode.count({ where: { email } }), 0);
});

test("MSG91 gets the template, the sender and the code", async (t) => {
  Object.assign(process.env, { MSG91_AUTH_KEY: "key", MSG91_EMAIL_DOMAIN: "mail.example.com", MSG91_OTP_TEMPLATE_ID: "global_otp" });
  t.after(() => { for (const name of ["MSG91_AUTH_KEY", "MSG91_EMAIL_DOMAIN", "MSG91_OTP_TEMPLATE_ID"]) delete process.env[name]; });
  t.mock.method(console, "error", () => {});
  let answer = Response.json({ status: "success", hasError: false });
  const fetched = t.mock.method(globalThis, "fetch", async () => answer);
  await realSend("a@example.com", "012345");
  const [url, init] = fetched.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(url, "https://control.msg91.com/api/v5/email/send");
  assert.equal((init.headers as Record<string, string>).authkey, "key");
  assert.deepEqual(JSON.parse(init.body as string), {
    recipients: [{ to: [{ email: "a@example.com", name: "a@example.com" }], variables: { otp: "012345", company_name: "RemjobHunt" } }],
    from: { email: "no-reply@mail.example.com", name: "RemjobHunt" }, domain: "mail.example.com", template_id: "global_otp",
  });
  for (const bad of [Response.json({}, { status: 401 }), Response.json({ status: "fail", hasError: true })]) {
    answer = bad;
    await assert.rejects(realSend("a@example.com", "012345"), { status: 502 });
  }
});
