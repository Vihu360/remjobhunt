import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { companySlug, markDuplicates, saveBoardFailure, saveBoardJobs } from "../src/import/save.ts";

// Runs against the database in DATABASE_URL, with a made-up board that it removes afterwards.
const board: Board = { name: "Closing Test Company", ats: "lever", token: "zz-closing-test" };
const job = (id: string): ImportedJob => ({
  id: `lever-zz-closing-test-${id}`, title: `Role ${id}`, company: board.name, source: "lever", category: "engineering",
  type: null, salary: null, hiresIn: "Remote", applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(),
  teamZone: null, coreHours: null, description: [],
});
const state = async () => Object.fromEntries((await prisma.job.findMany({
  where: { board: { token: board.token } }, select: { externalId: true, isClosed: true },
})).map((j) => [j.externalId, j.isClosed]));

after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(board.name) } });
  await prisma.$disconnect();
});

test("jobs a board stops listing are closed, and open again if they come back", async () => {
  await saveBoardJobs(board, "curated", [job("a"), job("b")]);
  assert.deepEqual(await state(), { a: false, b: false });
  await saveBoardJobs(board, "curated", [job("a")]);
  assert.deepEqual(await state(), { a: false, b: true });
  await saveBoardJobs(board, "curated", [job("a"), job("b")]);
  assert.deepEqual(await state(), { a: false, b: false });
});

test("a failing board keeps its jobs at first, and closes them after 48 hours of failures", async () => {
  assert.deepEqual(await saveBoardFailure(board, "curated", "fetch failed"), { closed: 0 });
  assert.deepEqual(await state(), { a: false, b: false });

  await prisma.board.update({ where: { ats_token: { ats: "lever", token: board.token } }, data: { lastOkAt: new Date(Date.now() - 49 * 3_600_000) } });
  assert.deepEqual(await saveBoardFailure(board, "curated", "404 Not Found"), { closed: 2 });
  assert.deepEqual(await state(), { a: true, b: true });

  await saveBoardJobs(board, "curated", [job("a")]);
  assert.deepEqual(await state(), { a: false, b: true });
});

test("the same role is shown once, the fullest copy first", async () => {
  const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const same = (id: string, title: string, postedAt: string, extra: Partial<ImportedJob> = {}) =>
    ({ ...job(id), title, postedAt, ...extra });
  await saveBoardJobs(board, "curated", [
    same("x1", "Senior Engineer", days(10)),
    same("x2", "Senior engineer!", days(1)),
    same("x3", "Senior Engineer", days(6), { salary: { min: 1, max: 2, currency: "USD", period: "year" } }),
    same("x4", "Senior Engineer", days(5), { hiresIn: "Remote, Germany" }),
  ]);
  await markDuplicates();
  const rows = await prisma.job.findMany({ where: { board: { token: board.token } }, select: { externalId: true, id: true, duplicateOfId: true } });
  const byExt = Object.fromEntries(rows.map((r) => [r.externalId, r]));
  // x1, x2 and x3 are one role whatever the pay: x3, which has pay, is shown. A different place (x4) is a different job.
  assert.equal(byExt.x3.duplicateOfId, null);
  assert.equal(byExt.x1.duplicateOfId, byExt.x3.id);
  assert.equal(byExt.x2.duplicateOfId, byExt.x3.id);
  assert.equal(byExt.x4.duplicateOfId, null);

  // When the shown one closes, the other is shown again.
  await saveBoardJobs(board, "curated", [same("x1", "Senior Engineer", days(10))]);
  await markDuplicates();
  const x1 = await prisma.job.findFirst({ where: { board: { token: board.token }, externalId: "x1" } });
  assert.equal(x1!.duplicateOfId, null);
});

test("a copy that applies on the company's own site is shown before a hiring system's", async () => {
  const copy = (id: string, applyUrl: string, extra: Partial<ImportedJob> = {}) => ({ ...job(id), title: "Staff Designer", applyUrl, ...extra });
  const pay = { min: 1, max: 2, currency: "USD", period: "year" } as const;
  const shownOf = async (jobs: ImportedJob[]) => {
    await saveBoardJobs(board, "curated", jobs);
    await markDuplicates();
    return (await prisma.job.findMany({ where: { board: { token: board.token }, closedAt: null, duplicateOfId: null }, select: { externalId: true } })).map((j) => j.externalId);
  };
  const greenhouse = copy("g", "https://job-boards.greenhouse.io/acme/jobs/1", { salary: pay });
  const ashby = copy("s", "https://jobs.ashbyhq.com/acme/1/application");
  // The company's own page wins even when the others say more.
  assert.deepEqual(await shownOf([greenhouse, ashby, copy("own", "https://acme.com/careers/1?gh_jid=1")]), ["own"]);
  // Without one, the fullest hiring system copy is the fallback.
  assert.deepEqual(await shownOf([greenhouse, ashby]), ["g"]);
});
