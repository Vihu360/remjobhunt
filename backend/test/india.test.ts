import assert from "node:assert/strict";
import { test } from "node:test";
import { boardInUrl } from "../src/import/commoncrawl.ts";
import { BOARDS } from "../src/import/companies.ts";
import { kekaJobs, workdayAway, workdayIndia, workdayPlace, zohoHost, zohoJobs } from "../src/import/readers.ts";

test("names Keka and Zoho Recruit boards in URLs", () => {
  assert.equal(boardInUrl("keka", "https://vyaparapp.keka.com/careers/jobdetails/168184"), "vyaparapp");
  assert.equal(boardInUrl("keka", "https://vyaparapp.keka.com/login"), null);
  assert.equal(boardInUrl("zoho", "https://acme.zohorecruit.in/jobs/Careers"), "acme.in");
  assert.equal(boardInUrl("zoho", "https://recruit.zohorecruit.com/x"), null);
  assert.equal(zohoHost("acme.in"), "https://acme.zohorecruit.in");
});

test("reads Keka jobs with their place and pay", () => {
  const post = { id: 7, title: "Manager", description: "<p>Hi</p>", departmentName: "Ops", publishedOn: "2026-12-10T06:29:01Z",
    jobLocations: [{ name: "Delhi", city: "Delhi", countryName: null }], salaryRange: { minimum: 400000, maximum: 600000, currency: "INR", salaryPeriod: 4 } };
  const [job, remote] = kekaJobs([post, { ...post, id: 8, title: "Writer (Remote)", salaryRange: { currency: "INR", salaryPeriod: 0 } }], "acme", { company: "Acme", source: "keka" });
  assert.equal(job.applyUrl, "https://acme.keka.com/careers/jobdetails/7");
  assert.equal(job.hiresIn, "Delhi, India");
  assert.equal(job.workplace, "onsite");
  assert.deepEqual(job.salary, { min: 400000, max: 600000, currency: "INR", period: "year" });
  assert.equal(remote.workplace, "remote");
  assert.equal(remote.hiresIn, "Remote, Delhi, India");
  assert.equal(remote.salary, null);
});

test("reads the job list in a Zoho careers page", () => {
  const list = [{ id: "71", Posting_Title: "R&D Analyst", City: "Pune", State: "Maharashtra", Country: "India", Job_Type: "Full time", Remote_Job: false, Date_Opened: "2026-12-10", Publish: true, Job_Description: "Role • One • Two" }];
  const value = JSON.stringify(list).replace(/&/g, "&amp;").replace(/"/g, "&#34;");
  const jobs = zohoJobs(`<input type="hidden" value="{&#34;a&#34;:1}"><input type="hidden" value="${value}" id="jobs">`, "acme.in", { company: "Acme", source: "zoho" })!;
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].title, "R&D Analyst");
  assert.equal(jobs[0].applyUrl, "https://acme.zohorecruit.in/jobs/Careers/71");
  assert.deepEqual(jobs[0].description, ["Role", "• One", "• Two"]);
  assert.equal(zohoJobs("<html></html>", "acme.in", { company: "Acme", source: "zoho" }), null);
});

test("filters a Workday board to India by country, or by its Indian cities", () => {
  assert.deepEqual(workdayIndia([{ facetParameter: "locationMainGroup", values: [{ facetParameter: "locationCountry", descriptor: "Countries", values: [{ descriptor: "India", id: "in" }, { descriptor: "Germany", id: "de" }] }] }]), { locationCountry: ["in"] });
  assert.deepEqual(workdayIndia([{ facetParameter: "locations", values: [{ descriptor: "Hyderabad, India", id: "h" }, { descriptor: "Indiana, US", id: "i" }, { descriptor: "Pune", id: "p" }] }]), { locations: ["h", "p"] });
  assert.equal(workdayIndia([{ facetParameter: "jobFamily", values: [{ descriptor: "India", id: "x" }] }]), null);
});

test("filters a Workday board to remote and hybrid jobs by its remote filter, or by its locations", () => {
  const places = { facetParameter: "locationMainGroup", values: [{ facetParameter: "locations", values: [{ descriptor: "Remote - USA", id: "r" }, { descriptor: "Austin, TX", id: "a" }, { descriptor: "Virtual", id: "v" }] }] };
  assert.deepEqual(workdayAway([places]), { locations: ["r", "v"] });
  assert.deepEqual(workdayAway([places, { facetParameter: "remoteType", values: [{ descriptor: "Fully Remote", id: "f" }, { descriptor: "On-site", id: "o" }, { descriptor: "Not Remote", id: "n" }] }]), { remoteType: ["f"] });
  assert.equal(workdayAway([{ facetParameter: "locations", values: [{ descriptor: "Austin, TX", id: "a" }] }]), null);
});

test("reads a company's own words for remote work on Workday", () => {
  for (const [label, workplace] of [["Remote", "remote"], ["Fully Remote", "remote"], ["Partially Remote", "hybrid"], ["Flexible", "hybrid"], ["On-Site", "onsite"], ["Non-Remote", "onsite"], ["", null], [undefined, null]] as const) {
    assert.equal(workdayPlace(label), workplace, String(label));
  }
});

test("lists each board once", () => {
  assert.equal(new Set(BOARDS.map((b) => `${b.ats}:${b.token.toLowerCase()}`)).size, BOARDS.length);
});
