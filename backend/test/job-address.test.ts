import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { companySlug, saveBoardJobs } from "../src/import/save.ts";
import { findJobs, jobAddress } from "../src/job-address.ts";
import { clearCaches, getJob, jobsById, searchJobs } from "../src/jobs.ts";

// Runs against the database in DATABASE_URL, with a made-up company that it removes afterwards.
const board: Board = { name: "Zz Address Test Group", ats: "ashby", token: "zz-address" };
const job = (id: string, title: string): ImportedJob => ({
  id, title, company: board.name, source: "ashby", category: "engineering", type: null, salary: null, hiresIn: "Remote",
  applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(), teamZone: null, coreHours: null, description: ["Text"],
});
const OLD = "ashby-zz-address-oracle.x%2Fy-1";
let id: bigint;

before(async () => {
  await saveBoardJobs(board, "ycombinator", [job(OLD, "AI Script Editor (m/f/d)"), job("ashby-zz-address-2", "Workday Consultant")]);
  id = (await prisma.job.findUniqueOrThrow({ where: { publicId: OLD } })).id;
  await prisma.company.update({ where: { slug: companySlug(board.name) }, data: { logoUrl: "https://app.ashbyhq.com/logo.png" } });
  clearCaches();
});
after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(board.name) } });
  await prisma.$disconnect();
});

test("an address is the title, the company and a number", () => {
  const at = (title: string, companyName = "Foxelli Group") => jobAddress({ id: 12345n, title, companyName });
  assert.equal(at("AI Script Editor"), "ai-script-editor-foxelli-group-12345");
  assert.equal(at("Développeur·se C++ / L’équipe"), "developpeur-se-c-lequipe-foxelli-group-12345");
  assert.equal(at("エンジニア"), "foxelli-group-12345");
  assert.equal(at("エンジニア", "会社"), "12345");
  assert.equal(at(`${"long ".repeat(15)}cuthere now`), `${"long-".repeat(15)}foxelli-group-12345`);
  assert.equal(at("x".repeat(200)), `${"x".repeat(80)}-foxelli-group-12345`);
});

test("finds a job by its address, its number, an outdated title and its old id", async () => {
  const now = `ai-script-editor-m-f-d-zz-address-test-group-${id}`;
  for (const given of [now, String(id), `another-title-${id}`, OLD]) assert.equal((await findJobs([given])).get(given)?.address, now, given);
  assert.equal((await getJob(OLD))?.id, now);
});

test("a hiring system's own number in an old id is never taken for ours", async () => {
  assert.equal((await findJobs([`greenhouse-gitlab-${id}`])).size, 0);
  assert.equal((await findJobs(["nothing", "nothing-999999999999999999", "9".repeat(40)])).size, 0);
  // But a title may begin with such a name.
  const other = (await prisma.job.findUniqueOrThrow({ where: { publicId: "ashby-zz-address-2" } })).id;
  const address = `workday-consultant-zz-address-test-group-${other}`;
  assert.equal((await findJobs([address])).get(address)?.id, other);
});

test("nothing sent out names the hiring system, besides the apply link", async () => {
  const slug = companySlug(board.name);
  const { jobs } = await searchJobs({ company: slug, sort: "newest", limit: 5 });
  assert.equal(jobs.length, 2);
  assert.doesNotMatch(JSON.stringify([jobs, await getJob(String(id))]), /ashby/i);
  assert.match(jobs[0]!.companyLogo!, new RegExp(`^/api/logos/${slug}\\.webp\\?v=[0-9a-f]{8}$`));
});

test("saved jobs come back under the id they were asked for by", async () => {
  const found = await jobsById([OLD, String(id), "ashby-gone-1"]);
  assert.deepEqual(found.map((j) => j.id), [OLD, String(id)]);
});
