import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { companySlug, saveBoardFailure, saveBoardJobs } from "../src/import/save.ts";

// Runs against the database in DATABASE_URL, with a made-up company and its boards, removed afterwards.
const NAME = "Crowded Import Company";
const boards = Array.from({ length: 24 }, (_, i): Board => ({ name: NAME, ats: "lever", token: `zz-crowded-${i}` }));
const jobOf = (board: Board): ImportedJob => ({
  id: `lever-${board.token}-a`, title: "Role a", company: board.name, source: "lever", category: "engineering",
  type: null, salary: null, hiresIn: "Remote", applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(),
  teamZone: null, coreHours: null, description: [],
});

after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(NAME) } });
  await prisma.$disconnect();
});

test("boards are all saved while other work holds every database connection", async () => {
  // The company first: boards of one new company saved at the same moment would race to add it.
  await prisma.company.create({ data: { slug: companySlug(NAME), name: NAME } });
  // All ten connections, for longer than Prisma waits for one by default (2 seconds).
  const busy = Array.from({ length: 10 }, () => prisma.$transaction(async (tx) => { await tx.$queryRaw`SELECT 1 FROM pg_sleep(3)`; }));
  const saves = boards.map((board, i) => (i % 4 ? saveBoardJobs(board, "curated", [jobOf(board)]) : saveBoardFailure(board, "curated", "429 Too Many Requests")));
  await Promise.all([...busy, ...saves]);
  assert.equal(await prisma.job.count({ where: { board: { token: { startsWith: "zz-crowded-" } }, closedAt: null } }), 18);
  assert.equal(await prisma.board.count({ where: { token: { startsWith: "zz-crowded-" }, lastOk: false } }), 6);
});

test("a save that fails gives its turn to the next", async () => {
  const [board] = boards;
  const broken = { ...jobOf(board), category: "no-such-category" as ImportedJob["category"] };
  const failed = await Promise.allSettled(Array.from({ length: 6 }, () => saveBoardJobs(board, "curated", [broken])));
  assert.ok(failed.every((r) => r.status === "rejected"));
  assert.equal((await saveBoardJobs(board, "curated", [jobOf(board)])).listed, 1);
});
