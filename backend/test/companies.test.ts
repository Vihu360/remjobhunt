import assert from "node:assert/strict";
import { after, test } from "node:test";
import { listCompanies } from "../src/companies.ts";
import { prisma } from "../src/db.ts";

// Runs the directory's queries against the database in DATABASE_URL. Reads only.
after(() => prisma.$disconnect());

test("the directory lists every company, those without recent openings last", async () => {
  const everyone = await prisma.company.count();
  for (const sort of ["jobs", "newest", "name"] as const) {
    const first = await listCompanies({ sort, limit: 5, offset: 0 });
    assert.equal(first.total, first.all);
    // Not exact: other tests and a running import add companies meanwhile.
    assert.ok(Math.abs(first.total - everyone) <= 25, `${first.total} listed of ${everyone}`);
    // Deep pages must stay quick: they once took longer than the site waits.
    const started = Date.now();
    const last = await listCompanies({ sort, limit: 5, offset: Math.max(0, first.total - 5) });
    assert.ok(Date.now() - started < 5000, `the last page by ${sort} took ${Date.now() - started} ms`);
    if (everyone) assert.ok(last.companies.length > 0);
    if (sort === "jobs" && first.companies.length) assert.ok(first.companies[0].jobs >= last.companies.at(-1)!.jobs);
  }
});

test("a type of work lists only companies hiring for it", async () => {
  const { companies, total } = await listCompanies({ sort: "jobs", category: "design", limit: 20, offset: 0 });
  assert.ok(total >= companies.length);
  assert.ok(companies.every((c) => c.jobs > 0 && c.categories.includes("design")));
});
