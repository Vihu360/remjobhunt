import assert from "node:assert/strict";
import { test } from "node:test";
import { boardInUrl } from "../src/import/commoncrawl.ts";
import { hibobJobs } from "../src/import/readers.ts";
import { boardOnPages } from "../src/import/website-boards.ts";

test("names a HiBob board in URLs", () => {
  assert.equal(boardInUrl("hibob", "https://acme.careers.hibob.com/jobs/029258e0"), "acme");
  assert.equal(boardInUrl("hibob", "https://www.hibob.com/careers"), null);
  assert.deepEqual(boardOnPages([`<a href="https://acme.careers.hibob.com/">Jobs</a>`]), { ats: "hibob", token: "acme" });
});

test("reads a HiBob job list", () => {
  const post = {
    id: "029258e0", title: "Stress Engineer", department: "Engineering", employmentType: "Contractor", site: "Bristol", country: "United Kingdom",
    workspaceTypeId: "hybrid", workspaceType: "Hybrid", publishedAt: "2026-12-15T09:44:46.563265Z", description: "<p>What we do</p>",
    requirements: "<ul><li>Experience</li></ul>", responsibilities: null, benefits: null, sectionLabels: { requirements: "What you bring" },
  };
  const jobs = hibobJobs([
    post,
    { ...post, id: "2", workspaceTypeId: "on_site", workspaceType: "On site", payTransparencyMinSalary: 50000, payTransparencyMaxSalary: 60000, payTransparencySalaryCurrency: "GBP", payTransparencySalaryPayPeriod: "Yearly" },
    { ...post, id: "3", workspaceTypeId: "remote", workspaceType: "Remote", hideLocationInformation: true },
    { ...post, id: "4", publishedAt: null },
  ], "acme", { company: "Acme", source: "hibob" });
  assert.deepEqual(jobs.map((job) => [job.id, job.workplace, job.hiresIn]), [
    ["hibob-acme-029258e0", "hybrid", "Bristol, United Kingdom"], ["hibob-acme-2", "onsite", "Bristol, United Kingdom"], ["hibob-acme-3", "remote", "Remote"],
  ]);
  assert.equal(jobs[0].applyUrl, "https://acme.careers.hibob.com/jobs/029258e0");
  assert.equal(jobs[0].type, "Contractor");
  assert.equal(jobs[0].salary, null);
  assert.deepEqual(jobs[1].salary, { min: 50000, max: 60000, currency: "GBP", period: "year" });
  assert.match(jobs[0].description.join("\n"), /What we do[\s\S]*What you bring[\s\S]*Experience/);
});
