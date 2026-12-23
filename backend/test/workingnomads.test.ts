import assert from "node:assert/strict";
import { test } from "node:test";
import { listingOf } from "../src/import/himalayas.ts";
import { boardsOfJobs } from "../src/import/workingnomads.ts";

test("finds the boards in Working Nomads apply links", () => {
  const boards = boardsOfJobs([
    { company: "The Athletic ", applyUrl: "https://jobs.lever.co/theathletic/6073104c-db29-44b6-976d-b0ad248d8967" },
    { company: "Kraken", applyUrl: "https://jobs.ashbyhq.com/kraken.com/abc" },
    { company: "Acme", applyUrl: "https://job-boards.greenhouse.io/acme/jobs/123" },
    { company: "Netflix", applyUrl: "https://explore.jobs.netflix.net/careers?pid=1" },
  ]);
  assert.deepEqual(boards.map((b) => `${b.ats}:${b.token}:${b.name}`), [
    "lever:theathletic:The Athletic",
    "ashby:kraken.com:Kraken",
    "greenhouse:acme:Acme",
  ]);
});

test("reads a Himalayas job as a listing of its company and title", () => {
  const job = {
    title: "Clinical Trial Manager", companyName: " ICON ", companySlug: "iconplc", employmentType: "Full Time",
    locationRestrictions: ["Romania", "Poland"], pubDate: 1797904144,
    guid: "https://himalayas.app/companies/iconplc/jobs/clinical-trial-manager-9703403118",
  };
  const listing = listingOf(job)!;
  assert.equal(listing.id, "himalayas-clinical-trial-manager-9703403118");
  assert.equal(listing.company, "ICON");
  assert.equal(listing.hiresIn, "Romania, Poland");
  assert.equal(listing.postedAt, new Date(1797904144 * 1000).toISOString());
  assert.deepEqual(listing.via, { companySlug: "iconplc", ats: null });
  assert.equal(listingOf({ ...job, locationRestrictions: [] })!.hiresIn, "Anywhere");
  assert.equal(listingOf({ ...job, companyName: "" }), null);
});
