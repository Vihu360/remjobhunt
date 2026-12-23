import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { companySlug, saveBoardJobs } from "../src/import/save.ts";

// Runs against the database in DATABASE_URL, with a made-up company that it removes afterwards.
// Y Combinator's job ids don't name the company's page, so they stay the same when the page's address changes.
const before: Board = { name: "Moved Board Test Company", ats: "ycombinator", token: "zz-moved-before" };
const now: Board = { ...before, token: "zz-moved-now" };
const job = (id: string): ImportedJob => ({
  id: `ycombinator-zz-moved-${id}`, title: `Role ${id}`, company: before.name, source: "ycombinator", category: "engineering",
  type: null, salary: null, hiresIn: "Remote", applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(),
  teamZone: null, coreHours: null, description: [],
});

after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(before.name) } });
  await prisma.$disconnect();
});

test("jobs follow a company whose board moved to a new address, as the same jobs", async () => {
  await saveBoardJobs(before, "ycombinator", [job("a"), job("b")]);
  const first = await prisma.job.findUniqueOrThrow({ where: { publicId: job("a").id } });
  // The old board was dropped, which closed its jobs.
  await prisma.job.updateMany({ where: { board: { token: before.token } }, data: { closedAt: new Date() } });

  await saveBoardJobs(now, "ycombinator", [job("a"), job("c")]);
  const jobs = await prisma.job.findMany({ where: { publicId: { startsWith: "ycombinator-zz-moved-" } }, include: { board: true }, orderBy: { publicId: "asc" } });
  assert.deepEqual(jobs.map((j) => [j.title, j.board.token, j.isClosed]), [
    ["Role a", now.token, false], ["Role b", before.token, true], ["Role c", now.token, false],
  ]);
  assert.equal(jobs[0].id, first.id, "the job keeps its row, so people who saved it still have it");
});
