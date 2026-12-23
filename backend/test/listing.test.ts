import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import { searchJobs } from "../src/jobs.ts";

// Runs the list queries against the database in DATABASE_URL. Reads only.
after(() => prisma.$disconnect());

test("every kind of list query runs: plain, sorted, searched, and the next page of each", async () => {
  for (const query of [{}, { sort: "pay" as const }, { q: "engineer" }, { q: "sales germany" }, { q: "remote" },
    { kind: "internship" as const }, { kind: "job" as const, experience: ["0-1" as const, "unstated" as const] }]) {
    const first = await searchJobs({ sort: "newest", limit: 3, ...query });
    assert.ok(Array.isArray(first.jobs), JSON.stringify(query));
    if (first.nextCursor) {
      const next = await searchJobs({ sort: "newest", limit: 3, ...query, cursor: first.nextCursor });
      const ids = new Set(first.jobs.map((j) => j.id));
      assert.ok(next.jobs.every((j) => !ids.has(j.id)), `the next page repeats a job: ${JSON.stringify(query)}`);
    }
  }
});
