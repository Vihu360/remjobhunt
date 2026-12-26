import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, test } from "node:test";
import { tellSite } from "../src/site.ts";

const before = { SITE_URL: process.env.SITE_URL, REVALIDATE_SECRET: process.env.REVALIDATE_SECRET };
afterEach(() => {
  for (const [key, value] of Object.entries(before)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

/** Runs `work` with a stand-in for the site, and gives what it was sent. */
async function received(work: () => Promise<void>, status = 200) {
  const got: { url?: string; authorization?: string; body: string }[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    got.push({ url: req.url, authorization: req.headers.authorization, body });
    res.writeHead(status).end("{}");
  }).listen(0);
  process.env.SITE_URL = `http://localhost:${(server.address() as AddressInfo).port}`;
  try {
    await work();
  } finally {
    server.close();
  }
  return got;
}

test("the site is told what changed, with the secret", async () => {
  process.env.REVALIDATE_SECRET = "s3cret";
  assert.deepEqual(await received(() => tellSite("jobs", "places")), [{ url: "/revalidate", authorization: "Bearer s3cret", body: '{"tags":["jobs","places"]}' }]);
});

test("without a secret nothing is sent", async () => {
  delete process.env.REVALIDATE_SECRET;
  assert.deepEqual(await received(() => tellSite("ads")), []);
});

test("a site that refuses or is away doesn't stop what was being done", async (t) => {
  t.mock.method(console, "error", () => {});
  process.env.REVALIDATE_SECRET = "s3cret";
  await received(() => tellSite("ads"), 500);
  process.env.SITE_URL = "http://localhost:1";
  await tellSite("ads");
});
