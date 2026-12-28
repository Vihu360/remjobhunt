import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import { insight, MIN_SAMPLE, payOf, report } from "../src/insights.ts";
import { searchJobs } from "../src/jobs.ts";

// Reads only.
after(() => prisma.$disconnect());

test("pay needs enough jobs, and is rounded", () => {
  assert.equal(payOf(MIN_SAMPLE - 1, [1, 2, 3]), null);
  assert.equal(payOf(MIN_SAMPLE, null), null);
  assert.deepEqual(payOf(MIN_SAMPLE, [92_510, 140_240, 185_260]), { currency: "USD", low: 92_500, median: 140_000, high: 185_500, jobs: MIN_SAMPLE });
});

test("the report and each page's numbers agree with the job list", async () => {
  const all = await report();
  assert.ok(all.all.paid <= all.all.jobs && all.all.anywhere <= all.all.jobs);
  for (const query of [{ category: "engineering" as const }, { country: ["DE"], anywhere: true }, { anywhere: true }, { experience: ["0-1" as const] }, { kind: "internship" as const }, { topic: "legal" as const }, { city: "US-new-york" }]) {
    const [numbers, list] = await Promise.all([insight(query), searchJobs({ ...query, workplace: ["remote"], sort: "newest", limit: 1 })]);
    assert.equal(numbers.jobs, list.matching, JSON.stringify(query));
  }
  for (const { pay } of [...all.roles, ...all.countries]) if (pay) assert.ok(pay.jobs >= MIN_SAMPLE && pay.low <= pay.median && pay.median <= pay.high);
});
