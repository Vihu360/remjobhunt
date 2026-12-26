import assert from "node:assert/strict";
import { test } from "node:test";
import { boardInUrl } from "../src/import/commoncrawl.ts";
import { dueNow, oracleCompany, oracleParts, teamtailorFeed, teamtailorHost } from "../src/import/readers.ts";
import { boardOnPages, dueForLook } from "../src/import/website-boards.ts";

test("names Teamtailor, Pinpoint and Oracle boards in URLs", () => {
  assert.equal(boardInUrl("teamtailor", "https://again.teamtailor.com/jobs/8888179-proteomics-scientist"), "again");
  assert.equal(boardInUrl("teamtailor", "https://acme.na.teamtailor.com/"), "acme.na");
  assert.equal(boardInUrl("teamtailor", "https://www.teamtailor.com/en/"), null);
  assert.equal(boardInUrl("pinpoint", "https://zencargo.pinpointhq.com/en/postings/a16293bc"), "zencargo");
  assert.equal(boardInUrl("pinpoint", "https://www.pinpointhq.com/pricing"), null);
  assert.equal(boardInUrl("oracle", "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/job/1"), "eeho.fa.us2/CX_45001");
  assert.equal(boardInUrl("oracle", "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001"), "jpmc.fa/CX_1001");
  assert.equal(boardInUrl("oracle", "https://objectstorage.us-ashburn-1.oraclecloud.com/n/x"), null);
  assert.equal(oracleParts("jpmc.fa/CX_1001").page, "https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001");
  assert.deepEqual(boardOnPages([`<a href="https://again.teamtailor.com/jobs">Jobs</a>`]), { ats: "teamtailor", token: "again" });
});

test("reads a Teamtailor feed", () => {
  const item = (id: number, status: string) => `<item><title>Dev &amp; Ops</title><description>&lt;p&gt;Hello&lt;/p&gt;</description>
    <pubDate>Fri, 18 Dec 2026 09:13:51 +0100</pubDate><link>https://jobs.acme.com/jobs/${id}-dev</link><remoteStatus>${status}</remoteStatus>
    <tt:locations><tt:location><tt:name>HQ</tt:name><tt:city>Helsinki</tt:city><tt:country>Finland</tt:country></tt:location></tt:locations></item>`;
  const { items, jobs } = teamtailorFeed(`<rss><channel><title>Acme</title>${item(1, "fully")}${item(2, "hybrid")}${item(3, "none")}</channel></rss>`, "acme", { company: "acme", source: "teamtailor" });
  assert.equal(items, 3);
  assert.deepEqual(jobs.map((j) => [j.id, j.workplace, j.hiresIn]), [
    ["teamtailor-acme-1", "remote", "Remote, Helsinki, Finland"], ["teamtailor-acme-2", "hybrid", "Helsinki, Finland"], ["teamtailor-acme-3", "onsite", "Helsinki, Finland"],
  ]);
  assert.equal(jobs[0].title, "Dev & Ops");
  assert.equal(jobs[0].company, "Acme");
  assert.deepEqual(jobs[0].description, ["Hello"]);
});

test("reads every saved job but only so many new ones at a time", () => {
  assert.deepEqual(dueNow([1, 2, 3, 4, 5], (n) => n === 4, 2), [1, 2, 4]);
});

test("takes a company's name from its Oracle careers page, unless it names none", () => {
  assert.equal(oracleCompany("Oracle Careers"), "Oracle");
  assert.equal(oracleCompany("Careers at Acme"), "Acme");
  assert.equal(oracleCompany("JPMC Candidate Experience page"), "JPMC");
  assert.equal(oracleCompany("Careers"), null);
  assert.equal(oracleCompany("Candidate Experience site"), null);
});

test("looks again at a website whose hiring system we can now read", () => {
  const last = { outcome: "other-system", website: "https://acme.com", checkedAt: new Date() };
  assert.equal(dueForLook({ ...last, otherSystem: "teamtailor" }, "https://acme.com"), true);
  assert.equal(dueForLook({ ...last, otherSystem: "homerun" }, "https://acme.com"), false);
});

test("a Teamtailor board can be on the company's own address", () => {
  assert.equal(teamtailorHost("acme"), "https://acme.teamtailor.com");
  assert.equal(teamtailorHost("acme.na"), "https://acme.na.teamtailor.com");
  assert.equal(teamtailorHost("careers.acme.com"), "https://careers.acme.com");
});
