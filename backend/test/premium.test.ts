import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, afterEach, test } from "node:test";
import express from "express";
import { prisma } from "../src/db.ts";
import { opening } from "../src/jobs.ts";
import { premiumGate, withoutPremium } from "../src/premium.ts";

const job = {
  id: "greenhouse-acme-1",
  applyUrl: "https://acme.com/apply/1",
  description: ["About Acme…"],
  fullDescription: ["About Acme", "The secret half"],
  founders: [{ name: "Ada Founder", linkedinUrl: "https://linkedin.com/in/ada" }],
  founderPosts: [],
  hiringContacts: [{ kind: "email", value: "jobs@acme.com" }],
  related: { similar: [{ id: "lever-other-2", applyUrl: "https://other.com/apply/2" }] },
};

after(() => prisma.$disconnect());
const before = process.env.IS_PREMIUM;
afterEach(() => {
  if (before === undefined) delete process.env.IS_PREMIUM;
  else process.env.IS_PREMIUM = before;
});

/** What a visitor is sent when a route answers with `job`. */
async function answer(url = "/", headers: Record<string, string> = {}) {
  const app = express().use(premiumGate).get("/", (_req, res) => { res.json(job); });
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    return await (await fetch(`http://localhost:${(server.address() as AddressInfo).port}${url}`, { headers })).text();
  } finally {
    server.close();
  }
}

test("apply links and founders are taken out at any depth, and named in locked", () => {
  assert.deepEqual(withoutPremium(job), {
    id: "greenhouse-acme-1",
    applyUrl: null,
    description: ["About Acme…"],
    fullDescription: null,
    founders: null,
    founderPosts: null,
    hiringContacts: [{ kind: "email", value: "jobs@acme.com" }],
    related: { similar: [{ id: "lever-other-2", applyUrl: null, locked: ["applyUrl"] }] },
    locked: ["applyUrl", "fullDescription", "founders"],
  });
  assert.equal(job.applyUrl, "https://acme.com/apply/1", "the original is left alone");
});

test("a company's website and careers page are premium, also when its description mentions them", () => {
  const company = { name: "Acme", website: "https://acme.com", careersUrl: null, description: ["See https://acme.com/jobs, or www.acme.com.", "We like Node.js."] };
  assert.deepEqual(withoutPremium(company), {
    name: "Acme", website: null, careersUrl: null, description: ["See (link in premium), or (link in premium).", "We like Node.js."], locked: ["website"],
  });
  assert.deepEqual(withoutPremium({ description: "Read https://acme.com" }), { description: "Read (link in premium)" });
});

test("the opening of a description is short, whole words, and never most of it", () => {
  const long = "About Acme:\n" + "We build useful things for people. ".repeat(60);
  const start = opening(long).join("\n");
  assert.ok(start.length <= 401 && start.length > 350, `${start.length}`);
  assert.ok(long.startsWith(start.slice(0, -1)) && /\w…$/.test(start));
  assert.ok(opening("Sweep the floor, then lock up.").join("").length <= 13);
  assert.ok(opening("a".repeat(3000)).join("").length <= 401);
  assert.deepEqual(opening(""), []);
});

test("without premium, a route's answer has none of it, whatever the visitor claims", async () => {
  delete process.env.IS_PREMIUM;
  for (const body of [await answer(), await answer("/?isPremium=true", { "x-is-premium": "true", cookie: `isPremium=true; remotejobs_session=${"a".repeat(64)}` })]) {
    assert.doesNotMatch(body, /acme\.com\/apply|other\.com\/apply|Ada Founder|linkedin|secret half/);
  }
});

test("with premium, the answer is whole", async () => {
  process.env.IS_PREMIUM = "true";
  assert.deepEqual(JSON.parse(await answer()), job);
});
