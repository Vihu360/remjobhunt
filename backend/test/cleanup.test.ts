import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import { clearOldTexts, deleteClosedJobs, lastDue } from "../src/import/cleanup.ts";
import type { Board } from "../src/import/companies.ts";
import { textMissing } from "../src/import/readers.ts";
import { companySlug, saveBoardJobs } from "../src/import/save.ts";

// Runs against the database in DATABASE_URL, with a made-up board and account that it removes afterwards.
const board: Board = { name: "Cleanup Test Company", ats: "lever", token: "zz-cleanup-test" };
const email = "zz-cleanup-test@example.com";
const job = (id: string, postedAt = new Date().toISOString()): ImportedJob => ({
  id: `lever-zz-cleanup-test-${id}`, title: `Role ${id}`, company: board.name, source: "lever", category: "engineering",
  type: null, salary: null, hiresIn: "Remote", applyUrl: "https://example.com/apply", postedAt,
  teamZone: null, coreHours: null, description: [],
});
const jobs = () => prisma.job.findMany({ where: { board: { token: board.token } }, orderBy: { externalId: "asc" } });

after(async () => {
  await prisma.account.deleteMany({ where: { email } });
  await prisma.company.deleteMany({ where: { slug: companySlug(board.name) } });
  await prisma.$disconnect();
});

test("closed jobs are deleted; open ones, however old, and saved ones are kept", async () => {
  const old = job("old", "2025-01-01T00:00:00Z");
  await saveBoardJobs(board, "curated", [old, job("closed"), job("saved"), job("twin")]);
  await saveBoardJobs(board, "curated", [old, job("twin")]);
  const byId = Object.fromEntries((await jobs()).map((j) => [j.externalId, j]));
  await prisma.job.update({ where: { id: byId.twin.id }, data: { duplicateOfId: byId.closed.id } });
  await prisma.account.create({ data: { email, passwordHash: "none", savedJobs: { create: { jobId: byId.saved.id } } } });

  assert.equal(await deleteClosedJobs(byId.closed.boardId), 1);
  const left = await jobs();
  assert.deepEqual(left.map((j) => j.externalId), ["old", "saved", "twin"]);
  // The open copy of a deleted job is shown in its place.
  assert.equal(left[2].duplicateOfId, null);
});

test("a deleted job that its board lists again comes back at the same address", async () => {
  await saveBoardJobs(board, "curated", [job("closed")]);
  const back = (await jobs()).find((j) => j.externalId === "closed");
  assert.equal(back?.publicId, "lever-zz-cleanup-test-closed");
  assert.equal(back?.closedAt, null);
});

test("open jobs too old to show lose their text and nothing else; newer ones keep it", async () => {
  const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const text = ["You have 5+ years of experience."];
  // Saved while new, then left to age, as on a board that isn't read any more.
  await saveBoardJobs(board, "curated", [{ ...job("aged"), description: text }, { ...job("fresh", days(14)), description: text }]);
  const aged = (await jobs()).find((j) => j.externalId === "aged")!;
  await prisma.job.update({ where: { id: aged.id }, data: { postedAt: days(16) } });
  assert.equal(await clearOldTexts(aged.boardId), 1);
  const byId = Object.fromEntries((await jobs()).map((j) => [j.externalId, j]));
  assert.equal(byId.aged.description, "");
  assert.deepEqual([byId.aged.title, byId.aged.applyUrl, byId.aged.experienceYears, byId.aged.closedAt], [aged.title, aged.applyUrl, aged.experienceYears, null]);
  assert.equal(byId.fresh.description, text[0]);

  // The next import doesn't bring it back, unless the job is posted again.
  await saveBoardJobs(board, "curated", [{ ...job("aged", days(16)), description: text }]);
  assert.equal((await jobs()).find((j) => j.externalId === "aged")!.description, "");
  await saveBoardJobs(board, "curated", [{ ...job("aged", days(0)), description: text }]);
  assert.equal((await jobs()).find((j) => j.externalId === "aged")!.description, text[0]);
});

test("a job's text is read again only when it's missing and the job is new enough to show", () => {
  const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  assert.equal(textMissing({ description: [] }, days(1)), true);
  assert.equal(textMissing({ description: [] }, days(16)), false);
  assert.equal(textMissing({ description: ["Text"] }, days(1)), false);
});

test("the clean-up is due at 23:55 in India", () => {
  const at = (time: string) => new Date(lastDue(Date.parse(time))).toISOString();
  assert.equal(at("2026-12-25T23:54:59+05:30"), "2026-12-24T18:25:00.000Z");
  assert.equal(at("2026-12-25T23:55:00+05:30"), "2026-12-25T18:25:00.000Z");
});
