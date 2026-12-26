import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { companySlug, saveBoardFailure, saveBoardJobs } from "../src/import/save.ts";

// Runs against the database in DATABASE_URL, with a made-up company and its boards, removed afterwards.
const NAME = "Outage Test Company";
const boards = Array.from({ length: 8 }, (_, i): Board => ({ name: NAME, ats: "website", token: `zz-outage-${i}` }));
const jobOf = (board: Board): ImportedJob => ({
  id: `website-${board.token}-a`, title: `Role ${board.token}`, company: NAME, source: "website", category: "engineering",
  type: null, salary: null, hiresIn: "Remote", applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(),
  teamZone: null, coreHours: null, description: [],
});
const lastRead = (tokens: string[], hoursAgo: number) =>
  prisma.board.updateMany({ where: { token: { in: tokens } }, data: { lastOkAt: new Date(Date.now() - hoursAgo * 3_600_000) } });
const open = () => prisma.job.count({ where: { board: { token: { startsWith: "zz-outage-" } }, closedAt: null } });

after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(NAME) } });
  await prisma.$disconnect();
});

test("a hiring system that is down keeps its jobs, and a board that is gone still loses them", async () => {
  for (const board of boards) await saveBoardJobs(board, "curated", [jobOf(board)]);
  const tokens = boards.map((b) => b.token);

  // Every board has failed for more than 48 hours: an outage.
  await lastRead(tokens, 49);
  for (const board of boards) assert.deepEqual(await saveBoardFailure(board, "curated", "503 Service Unavailable"), { closed: 0 });
  assert.equal(await open(), 8);

  // It is coming back, and only a few have been read so far: the others still wait.
  await lastRead(tokens.slice(0, 2), 0);
  assert.deepEqual(await saveBoardFailure(boards[7], "curated", "503 Service Unavailable"), { closed: 0 });

  // The system works again but one board doesn't: that one is gone.
  await lastRead(tokens.slice(0, 7), 0);
  assert.deepEqual(await saveBoardFailure(boards[7], "curated", "404 Not Found"), { closed: 1 });
  assert.equal(await open(), 7);
});
