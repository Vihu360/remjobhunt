import assert from "node:assert/strict";
import { test } from "node:test";
import { parseApi } from "../src/import/remoteok.ts";

const now = Date.parse("2026-12-18T12:00:00Z");
const legal = { last_updated: 1797590433, legal: "API Terms of Service: ..." };
const job = (extra: object) => ({
  id: "1139098", date: "2026-12-17T10:40:07+00:00", company: "Acme &amp; Co", position: "Senior Engineer",
  location: "US Only", description: "<p>Hi</p>", apply_url: "https://remoteOK.com/remote-jobs/x", ...extra,
});

test("skips the terms notice and reads company, title and location", () => {
  const [first, ...rest] = parseApi([legal, job({})], now);
  assert.equal(rest.length, 0);
  assert.equal(first.id, "remoteok-1139098");
  assert.equal(first.company, "Acme & Co");
  assert.equal(first.title, "Senior Engineer");
  assert.equal(first.hiresIn, "US Only");
  assert.equal(first.source, "remoteok");
  assert.equal(first.via, undefined);
});

test("takes the board from a link in the post, and drops old or incomplete posts", () => {
  const [hinted] = parseApi([job({ description: '<a href="https://jobs.ashbyhq.com/Acme/abc">Apply</a>' })], now);
  assert.deepEqual(hinted.via, { companySlug: "acme", ats: "ashby" });
  assert.equal(parseApi([job({ date: "2026-01-01T00:00:00Z" })], now).length, 0);
  assert.equal(parseApi([job({ company: "" })], now).length, 0);
  assert.throws(() => parseApi({ error: "nope" }, now));
});
