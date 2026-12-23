import assert from "node:assert/strict";
import { test } from "node:test";
import { boardInUrl } from "../src/import/commoncrawl.ts";

test("reads a company's board from a crawled careers URL", () => {
  assert.equal(boardInUrl("bamboohr", "https://acme.bamboohr.com/careers/42"), "acme");
  assert.equal(boardInUrl("bamboohr", "https://acme.bamboohr.com/jobs/view.php?id=3"), "acme");
  assert.equal(boardInUrl("greenhouse", "https://boards.greenhouse.io/gitlab/jobs/123"), "gitlab");
  assert.equal(boardInUrl("greenhouse", "https://job-boards.greenhouse.io/Anthropic"), "anthropic");
  assert.equal(boardInUrl("greenhouse", "https://boards.greenhouse.io/embed/job_board?for=acme&b=x"), "acme");
  assert.equal(boardInUrl("lever", "https://jobs.lever.co/binance/abc-123/apply"), "binance");
  assert.equal(boardInUrl("ashby", "https://jobs.ashbyhq.com/1Password/abc"), "1password");
  assert.equal(boardInUrl("ashby", "https://jobs.ashbyhq.com/Acme%20Labs"), "acme labs");
  assert.equal(boardInUrl("workday", "https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/x"), "nvidia.wd5/NVIDIAExternalCareerSite");
  assert.equal(boardInUrl("workday", "https://acme.wd1.myworkdayjobs.com/Careers"), "acme.wd1/Careers");
  assert.equal(boardInUrl("workable", "https://apply.workable.com/blueground/j/DF694D45CA/"), "blueground");
  assert.equal(boardInUrl("smartrecruiters", "https://jobs.smartrecruiters.com/BoschGroup/744000167842060"), "boschgroup");
  assert.equal(boardInUrl("personio", "https://acme.jobs.personio.de/job/123"), "acme");
  assert.equal(boardInUrl("personio", "https://acme.jobs.personio.com/"), "acme");
  assert.equal(boardInUrl("recruitee", "https://bunq.recruitee.com/o/x"), "bunq");
  assert.equal(boardInUrl("breezy", "https://acme.breezy.hr/p/abc"), "acme");
});

test("skips the hiring systems' own pages", () => {
  assert.equal(boardInUrl("bamboohr", "https://www.bamboohr.com/careers"), null);
  assert.equal(boardInUrl("bamboohr", "https://acme.bamboohr.com/login"), null);
  assert.equal(boardInUrl("greenhouse", "https://boards.greenhouse.io/embed/job_app?token=1"), null);
  assert.equal(boardInUrl("ashby", "https://jobs.ashbyhq.com/api/x"), null);
  assert.equal(boardInUrl("workday", "https://acme.wd1.myworkdayjobs.com/wday/cxs/x"), null);
  assert.equal(boardInUrl("workable", "https://apply.workable.com/j/ABC123"), null);
  assert.equal(boardInUrl("recruitee", "https://www.recruitee.com/pricing"), null);
  assert.equal(boardInUrl("breezy", "https://app.breezy.hr/signin"), null);
});
