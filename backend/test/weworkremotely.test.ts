import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFeed } from "../src/import/weworkremotely.ts";

const item = (title: string, guid: string, date: string, description = "") => `<item>
  <title>${title}</title><region>Anywhere in the World</region><type>Full-Time</type>
  <description>${description}</description><pubDate>${date}</pubDate>
  <guid>https://weworkremotely.com/remote-jobs/${guid}</guid>
  <link>https://weworkremotely.com/remote-jobs/${guid}?utm_source=rss&amp;utm_medium=feed</link>
</item>`;
const now = Date.parse("2026-12-18T12:00:00Z");

test("reads company, title, region and type from a feed item", () => {
  const [job] = parseFeed(item("Acme &amp; Co: Senior Engineer: Platform", "acme-senior-engineer", "Wed, 16 Dec 2026 10:00:00 +0000"), now);
  assert.equal(job.id, "weworkremotely-acme-senior-engineer");
  assert.equal(job.company, "Acme & Co");
  assert.equal(job.title, "Senior Engineer: Platform");
  assert.equal(job.hiresIn, "Anywhere in the World");
  assert.equal(job.type, "Full-Time");
  assert.equal(job.via, undefined);
});

test("takes the board from a Greenhouse, Ashby, Lever or BambooHR link in the post", () => {
  const link = (url: string) => `&lt;a href="${url}"&gt;Apply&lt;/a&gt;`;
  const date = "Wed, 16 Dec 2026 10:00:00 +0000";
  assert.deepEqual(parseFeed(item("A: B", "a", date, link("https://job-boards.greenhouse.io/acme/jobs/123")), now)[0].via, { companySlug: "acme", ats: "greenhouse" });
  assert.deepEqual(parseFeed(item("A: B", "a", date, link("https://jobs.ashbyhq.com/Acme/abc")), now)[0].via, { companySlug: "acme", ats: "ashby" });
  assert.deepEqual(parseFeed(item("A: B", "a", date, link("https://jobs.lever.co/acme/abc")), now)[0].via, { companySlug: "acme", ats: "lever" });
  assert.deepEqual(parseFeed(item("A: B", "a", date, link("https://acme.bamboohr.com/careers/42")), now)[0].via, { companySlug: "acme", ats: "bamboohr" });
});

test("skips posts older than 90 days and items without a company", () => {
  assert.equal(parseFeed(item("Acme: Old", "old", "Mon, 01 Jun 2026 10:00:00 +0000"), now).length, 0);
  assert.equal(parseFeed(item("No company here", "x", "Wed, 16 Dec 2026 10:00:00 +0000"), now).length, 0);
});
