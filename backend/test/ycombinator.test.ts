import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCompanyPage, postedAgo } from "../src/import/ycombinator.ts";

const page = (posts: object[]) => {
  const data = JSON.stringify({ component: "WaasShowJobsPage", props: { jobPostings: posts } });
  return `<div id="app" data-page="${data.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"></div>`;
};
const post = {
  id: 7, title: "Backend Engineer", companyName: "Acme & Co", location: "Remote (US)", type: "Full-time", salaryRange: "$150K - $190K",
  url: "/companies/acme/jobs/AbC-backend-engineer", createdAt: "3 days", prettyRole: "Engineering", skills: ["Go", "Postgres"], companyOneLiner: "Robots",
};
const now = new Date("2026-12-18T00:00:00Z");

test("reads a YC company's remote jobs with the company's YC name for the board search", () => {
  const [job] = parseCompanyPage(page([post]), "acme", now);
  assert.equal(job.id, "ycombinator-7");
  assert.equal(job.company, "Acme & Co");
  assert.equal(job.hiresIn, "Remote (US)");
  assert.deepEqual(job.salary, { min: 150_000, max: 190_000, currency: "USD", period: "year" });
  assert.deepEqual(job.via, { companySlug: "acme", ats: null });
  assert.equal(job.applyUrl, "https://www.ycombinator.com/companies/acme/jobs/AbC-backend-engineer");
  assert.equal(job.postedAt, "2026-12-15T00:00:00.000Z");
  assert.equal(job.category, "engineering");
  assert.ok(job.description.includes("• Skills: Go, Postgres"));
});

test("turns YC's relative post dates into dates, by the day", () => {
  const at = new Date("2026-12-18T09:30:00Z");
  assert.equal(postedAgo("about 1 year", at), "2025-12-18T00:00:00.000Z");
  assert.equal(postedAgo("2 months", at), "2026-10-18T00:00:00.000Z");
  assert.equal(postedAgo("about 5 hours", at), "2026-12-18T00:00:00.000Z");
  assert.equal(postedAgo("less than a minute", at), "2026-12-18T00:00:00.000Z");
  assert.equal(postedAgo(null, at), at.toISOString());
});

test("marks office jobs on-site, and skips pages without job data", () => {
  assert.equal(parseCompanyPage(page([{ ...post, location: "San Francisco, CA, US" }]), "acme", now)[0].workplace, "onsite");
  assert.equal(parseCompanyPage(page([post]), "acme", now)[0].workplace, "remote");
  assert.equal(parseCompanyPage("<html></html>", "acme", now).length, 0);
});
