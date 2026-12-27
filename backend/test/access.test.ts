import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, afterEach, before, test } from "node:test";
import express, { type ErrorRequestHandler } from "express";
import { mayReadCompanies, readGate, throughSite } from "../src/access.ts";
import { prisma } from "../src/db.ts";
import { AccountError } from "../src/errors.ts";

const onError: ErrorRequestHandler = (error, _req, res, _next) => { res.status(error instanceof AccountError ? error.status : 500).end(); };
const server = express().use(throughSite).use(readGate)
  .get("/api/companies", async (req, res) => { await mayReadCompanies(req); res.end(); })
  .use((_req, res) => { res.end(); }).use(onError).listen(0);
before(() => new Promise((resolve) => (server.listening ? resolve(null) : server.once("listening", resolve))));
after(async () => { server.close(); await prisma.$disconnect(); });

const env = { IS_PREMIUM: process.env.IS_PREMIUM, SITE_KEY: process.env.SITE_KEY };
afterEach(() => { for (const [key, value] of Object.entries(env)) if (value === undefined) delete process.env[key]; else process.env[key] = value; });

const status = async (path: string, headers: Record<string, string> = {}) =>
  (await fetch(`http://localhost:${(server.address() as AddressInfo).port}${path}`, { headers })).status;
const visitor = (address: string) => ({ "x-visitor": address });

test("with a site key, only the site reaches the API", async () => {
  process.env.SITE_KEY = "the-key";
  process.env.IS_PREMIUM = "true";
  assert.equal(await status("/api/jobs"), 403);
  assert.equal(await status("/api/jobs", { "x-site-key": "the-kez" }), 403);
  assert.equal(await status("/API/jobs", { "x-site-key": "" }), 403);
  assert.equal(await status("/api/jobs", { "x-site-key": "the-key" }), 200);
  for (const open of ["/api/health", "/api/logos/acme.webp", "/api/webhooks/dodo", "/api/ads/12/image"]) assert.equal(await status(open), 200, open);
  assert.equal(await status("/api/ads/12/edit"), 403);
});

test("a visitor without premium gets no lists, jobs, companies or sitemaps", async () => {
  delete process.env.SITE_KEY;
  process.env.IS_PREMIUM = "false";
  for (const path of ["/api/jobs", "/api/jobs?limit=100", "/api/jobs/analyst-acme-1", "/api/companies", "/api/companies/acme", "/api/places/france", "/api/places",
    "/api/countries", "/api/insights", "/api/sitemap", "/api/sitemap/jobs/0", "/api/job-address/1", "/API/JOBS", "/api/jobs/"]) {
    assert.equal(await status(path, visitor("203.0.113.1")), 403, path);
  }
  assert.equal(await status("/api/jobs"), 200, "the site builds its pages from it");
  assert.equal(await status("/api/companies"), 403, "but its pages are for everyone, so companies stay out of them");
});

test("premium opens lists and pages, never the sitemaps, and only so many", async () => {
  delete process.env.SITE_KEY;
  process.env.IS_PREMIUM = "true";
  const me = visitor("203.0.113.2");
  assert.equal(await status("/api/sitemap/jobs/0", me), 403);
  assert.equal(await status("/api/places", me), 403);
  const lists = [];
  for (let i = 0; i < 61; i++) lists.push(await status(i % 2 ? "/api/jobs" : "/api/companies", me));
  assert.deepEqual([lists.filter((s) => s === 200).length, lists.at(-1)], [60, 429]);
  assert.equal(await status("/api/jobs/analyst-acme-1", me), 200, "single jobs are counted apart");
  assert.equal(await status("/api/jobs", visitor("203.0.113.3")), 200, "others aren't held up");
});

test("saved jobs are looked up for anyone, but not without end", async () => {
  delete process.env.SITE_KEY;
  process.env.IS_PREMIUM = "false";
  const answers = [];
  for (let i = 0; i < 21; i++) answers.push(await status("/api/jobs/lookup", visitor("203.0.113.4")));
  assert.deepEqual([answers[19], answers[20]], [200, 429]);
});
