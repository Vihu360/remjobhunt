import assert from "node:assert/strict";
import { test } from "node:test";
import { boardOfLink } from "../src/import/commoncrawl.ts";
import { boardsInPost, linksIn } from "../src/import/hackernews.ts";
import { jobPageCompany, newestJobs } from "../src/import/portfolio.ts";

test("keeps each company's newest job page from a portfolio sitemap", () => {
  const newest = newestJobs([
    "https://jobs.accel.com/companies/pagerduty/jobs/59012110-senior-compensation-partner",
    "https://jobs.accel.com/companies/pagerduty/jobs/60000000-engineer",
    "https://jobs.accel.com/companies/basis/jobs/10-designer",
    "https://jobs.accel.com/companies/basis",
  ]);
  assert.equal(newest.size, 2);
  assert.match(newest.get("pagerduty")![0], /60000000/);
  assert.equal(newest.get("pagerduty")!.length, 2);
});

test("reads the apply link and company from a Getro job page", () => {
  const data = { props: { pageProps: { initialState: { jobs: { currentJob: {
    applicationPath: "https://job-boards.greenhouse.io/acme/jobs/123", organization: { name: " Acme ", domain: "acme.com" },
  } } } } } };
  const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`;
  assert.deepEqual(jobPageCompany(html), { name: "Acme", website: "https://acme.com", applyUrl: "https://job-boards.greenhouse.io/acme/jobs/123" });
  assert.deepEqual(jobPageCompany("<html></html>"), { name: null, website: null, applyUrl: null });
  const copied = { props: { pageProps: { initialState: { jobs: { currentJob: {
    applicationPath: null, url: "https://jobs.ashbyhq.com/bobyard/39196a79/application", organization: { name: "Bobyard", domain: "bobyard.com" },
  } } } } } };
  assert.equal(jobPageCompany(`<script id="__NEXT_DATA__">${JSON.stringify(copied)}</script>`).applyUrl, "https://jobs.ashbyhq.com/bobyard/39196a79/application");
});

test("names the board in apply links on the systems we read", () => {
  assert.deepEqual(boardOfLink("https://job-boards.greenhouse.io/acme/jobs/123"), { ats: "greenhouse", token: "acme" });
  assert.deepEqual(boardOfLink("https://jobs.lever.co/acme/abc-123/apply"), { ats: "lever", token: "acme" });
  assert.deepEqual(boardOfLink("https://jobs.ashbyhq.com/acme/abc"), { ats: "ashby", token: "acme" });
  assert.equal(boardOfLink("https://careers.acme.com/jobs/1"), null);
});

test("finds boards in a Hacker News post's links", () => {
  const post = 'Acme | Remote<p>Apply: <a href="https:&#x2F;&#x2F;jobs.ashbyhq.com&#x2F;acme" rel="nofollow">https:&#x2F;&#x2F;jobs.ashbyhq.com&#x2F;acme</a> or https://jobs.lever.co/other.';
  assert.ok(linksIn(post).includes("https://jobs.ashbyhq.com/acme"));
  assert.deepEqual(boardsInPost(post).map((b) => `${b.ats}:${b.token}`).sort(), ["ashby:acme", "lever:other"]);
});
