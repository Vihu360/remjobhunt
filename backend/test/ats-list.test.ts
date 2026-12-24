import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { BoardJob } from "../src/import/ats.ts";
import { discoverAtsList, judge, parseList, type ListedBoard } from "../src/import/ats-list.ts";

const job = (title: string, extra: Partial<BoardJob> = {}): BoardJob => ({
  id: title, title, company: "zz", source: "ashby", category: "operations", type: null, salary: null, hiresIn: "Berlin", applyUrl: "https://example.com",
  postedAt: new Date().toISOString(), teamZone: null, coreHours: null, description: [], workplace: "onsite", remote: false, ...extra,
});
const many = (n: number, extra: Partial<BoardJob> = {}) => Array.from({ length: n }, (_, i) => job(`Role ${i}`, extra));

test("reads the list, leaving out systems we don't read and names unsafe in an address", () => {
  assert.deepEqual(parseList('ats,slug,company_name,open_jobs,board_url\ngreenhouse,Acme,"Acme, ""Inc""",12,https://x\nashby,beta,beta,3,\nicims,c,C,1,\nbreezy,evil.com/x,E,1,\n'), [
    { ats: "greenhouse", token: "acme", name: 'Acme, "Inc"', open: 12 },
    { ats: "ashby", token: "beta", name: null, open: 3 },
  ]);
});

test("keeps remote companies and small startups", () => {
  assert.equal(judge(many(100, { workplace: "remote" })), "keep");
  assert.equal(judge([job("Cook"), job("Support", { workplace: "remote" })]), "keep");
  assert.equal(judge([job("Developer", { category: "engineering" })]), "keep");
});

test("leaves out quiet boards, reposters, local employers and large companies", () => {
  assert.equal(judge([]), "quiet");
  assert.equal(judge(many(301, { workplace: "remote" }), 120), "too large", "more jobs than the list says");
  assert.equal(judge(many(3, { workplace: "remote", postedAt: "2020-01-01T00:00:00Z" })), "quiet");
  assert.equal(judge(Array.from({ length: 40 }, (_, i) => job(`Tutor ${i % 5}`, { workplace: "remote" }))), "reposts");
  assert.equal(judge([job("Cook"), job("Waiter")]), "not remote or a startup");
  assert.equal(judge([job("Data Analyst", { category: "data" }), ...many(9)]), "not remote or a startup", "one office job among local ones");
  assert.equal(judge([job("Developer", { category: "engineering" })], 250), "not remote or a startup", "a large employer with one recent job");
  assert.equal(judge([...many(60, { category: "engineering" }), job("Support", { workplace: "remote" })]), "not remote or a startup");
});

// Runs against the database in DATABASE_URL, with made-up boards that it removes afterwards.
after(async () => {
  await prisma.foundBoard.deleteMany({ where: { token: { startsWith: "zz-list-" } } });
  await prisma.$disconnect();
});

test("saves each board's check once, and leaves other sources' boards alone", async () => {
  await prisma.foundBoard.create({ data: { ats: "ashby", token: "zz-list-other", foundVia: "commoncrawl", checkedAt: new Date(0) } });
  const board = (name: string, open = 5): ListedBoard => ({ ats: "ashby", token: `zz-list-${name}`, name, open });
  const read: string[] = [];
  const options = {
    pauseMs: 0, list: async () => [board("good"), board("cafe"), board("other"), board("huge", 5000), board("broken")], nameOf: async () => null,
    read: async ({ token }: { token: string }) => {
      read.push(token);
      if (token.endsWith("broken")) throw new Error("404 Not Found");
      return token.endsWith("good") ? [job("Support", { workplace: "remote" })] : [job("Cook")];
    },
  };
  assert.equal((await discoverAtsList(undefined, options)).withJobs, 1);
  assert.deepEqual(read, ["zz-list-good", "zz-list-cafe", "zz-list-broken"]);
  const rows = await prisma.foundBoard.findMany({ where: { token: { startsWith: "zz-list-" }, foundVia: "atslist" }, orderBy: { token: "asc" } });
  assert.deepEqual(rows.map((r) => [r.token, r.wanted]), [["zz-list-broken", 0], ["zz-list-cafe", 0], ["zz-list-good", 1]]);
  assert.equal((await discoverAtsList(undefined, options)).checked, 0, "not due again yet");
});
