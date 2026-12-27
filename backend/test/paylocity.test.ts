import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readBoard } from "../src/import/ats.ts";
import { boardInUrl } from "../src/import/commoncrawl.ts";
import { paylocityDetail, paylocityList, paylocityPay, paylocityPlace } from "../src/import/readers.ts";

const TOKEN = "b2feafd1-33c4-4105-aecb-7c18bbe1eb9d";
const post = (JobId: number, extra = {}) => ({
  JobId, JobTitle: "Analyst", LocationName: "RICHMOND - 200", PublishedDate: new Date(Date.now() - 86_400_000).toISOString(), IsInternal: false, HiringDepartment: null,
  JobLocation: { City: "Richmond", State: "VA", Country: "USA" }, IsRemote: false, IndeedRemoteType: 2, ...extra,
});
const list = (jobs: unknown[]) => `<title>Acme &amp; Co - Job Opportunities</title><script>window.pageData = ${JSON.stringify({ Departments: [], Jobs: jobs })};</script>`;
const page = `<div class="job-preview-details"><div class="job-listing-header">Job Type</div><div>Full-time</div>
  <div class="job-listing-header">Description</div><div><p>The work</p></div><div class="job-listing-header">Requirements</div><div><ul><li>Experience</li></ul></div>
  <div class="job-listing-header">Salary Description</div><div>$90,000 - $120,000</div></div><div class="preview-bottom-apply-btn"><a>Apply</a></div>`;

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test("names a Paylocity board in URLs", () => {
  for (const path of [`All/${TOKEN}/Acme`, `Details/4741225/${TOKEN.toUpperCase()}`]) assert.equal(boardInUrl("paylocity", `https://recruiting.paylocity.com/Recruiting/Jobs/${path}`), TOKEN);
  assert.equal(boardInUrl("paylocity", "https://recruiting.paylocity.com/Recruiting/Jobs/Apply/4741225"), null);
});

test("reads a Paylocity job list, without internal jobs", () => {
  const read = paylocityList(list([post(1), post(2, { IsInternal: true })]))!;
  assert.equal(read.name, "Acme & Co");
  assert.deepEqual(read.posts.map((p) => p.JobId), [1]);
  assert.equal(paylocityList("<html></html>"), null);
});

test("tells remote, hybrid and office jobs apart on Paylocity", () => {
  const at = (extra: object) => { const { workplace, hiresIn } = paylocityPlace(post(1, extra)); return [workplace, hiresIn]; };
  assert.deepEqual(at({}), ["onsite", "Richmond, VA, United States"]);
  assert.deepEqual(at({ IsRemote: true }), ["remote", "Remote, Richmond, VA, United States"]);
  assert.deepEqual(at({ IsRemote: true, IndeedRemoteType: 1 }), ["hybrid", "Hybrid, Richmond, VA, United States"]);
  assert.deepEqual(at({ LocationName: "Hybrid in Burlington, MA", JobLocation: { City: "Burlington", State: "MA", Country: "USA" } }), ["hybrid", "Hybrid, Burlington, MA, United States"]);
  assert.deepEqual(at({ IsRemote: true, LocationName: "Remote Worker - N/A", JobLocation: { City: null, State: null, Country: "USA" } }), ["remote", "Remote, United States"]);
  assert.deepEqual(at({ IsRemote: true, LocationName: "US Remote - WA or TX", JobLocation: null }), ["remote", "US Remote - WA or TX"]);
});

test("reads pay in a company's own words", () => {
  const pay = (text: string, country?: string) => { const p = paylocityPay(text, country); return p && [p.min, p.max, p.currency, p.period]; };
  assert.deepEqual(pay("$180,000.00-$215,000.00 annually + Bonus and 401k"), [180000, 215000, "USD", "year"]);
  assert.deepEqual(pay("Hourly Rate: $64.90 - $86.53"), [64.9, 86.53, "USD", "hour"]);
  assert.deepEqual(pay("$20.00-$22.00"), [20, 22, "USD", "hour"]);
  assert.deepEqual(pay("$150-$300K, includes base + commission"), [150000, 300000, "USD", "year"]);
  assert.deepEqual(pay("$65,000 - $80,000 CAD"), [65000, 80000, "CAD", "year"]);
  assert.equal(pay("Union Position - Top Rate: 9"), null);
});

test("a remote-only read asks only for remote and hybrid jobs' pages, and not for saved ones", async () => {
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    return new Response(/\/All\//.test(url) ? list([post(1), post(2, { IsRemote: true }), post(3, { IsRemote: true, IndeedRemoteType: 1 })]) : page);
  }) as typeof fetch;
  const saved = new Map([["3", { description: ["Saved"], salary: null, postedAt: "", hiresIn: "", savedType: "Contract" }]]);
  const jobs = await readBoard({ name: "Acme", ats: "paylocity", token: TOKEN, only: "remote" }, saved);
  assert.equal(asked.length, 2);
  const job = jobs.find((j) => j.id.endsWith("-2"))!;
  assert.equal(job.applyUrl, `https://recruiting.paylocity.com/recruiting/jobs/Details/2/${TOKEN}`);
  assert.deepEqual([job.type, job.salary?.max, job.workplace], ["Full-time", 120000, "remote"]);
  assert.match(job.description.join("\n"), /The work[\s\S]*Requirements[\s\S]*Experience/);
  assert.deepEqual(jobs.find((j) => j.id.endsWith("-3"))!.description, ["Saved"]);
  assert.equal(paylocityDetail("<html></html>"), null);
});
