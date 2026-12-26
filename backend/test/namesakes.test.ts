import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { compareNamesakes, domainName, sameJobs } from "../src/import/namesakes.ts";
import { boardCompanySlug, saveBoardJobs } from "../src/import/save.ts";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const mine: Board = { name: "Zzvega", ats: "ashby", token: "zzvegatech" };
const read = { board: { name: "Zzvega", ats: "ashby", token: "zzvega" } as Board, website: "https://www.zzvega-alts.com/", titles: ["AI Engineer", "Account Executive", "Design Engineer", "Product Manager"] };
/** A web where zzvegatech's board names `website` and lists `titles`, and each home page has the text given. */
function web(website: string | null, titles: string[], homes: Record<string, string | null>) {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    const answer = (body: string, status = 200) => Object.defineProperty(new Response(body, { status, headers: { "content-type": body.startsWith("{") ? "application/json" : "text/html" } }), "url", { value: url });
    if (url.startsWith("https://jobs.ashbyhq.com/")) return answer(website ? `{"publicWebsite":"${website}"}` : "{}");
    if (url.startsWith("https://api.ashbyhq.com/")) {
      return answer(JSON.stringify({ jobs: titles.map((title, i) => ({ id: `${i}`, title, location: "Remote", isRemote: true, isListed: true, publishedAt: new Date().toISOString(), jobUrl: `https://jobs.ashbyhq.com/zzvegatech/${i}`, applyUrl: `https://jobs.ashbyhq.com/zzvegatech/${i}/application`, descriptionHtml: "<p>Work</p>" })) }));
    }
    const home = homes[new URL(url).hostname];
    return home == null ? answer("", 404) : answer(home);
  }) as typeof fetch;
}
const homes = { "www.zzvegaclaims.com": "<h1>Claims</h1>", "www.zzvega-alts.com": "<h1>Funds</h1>" };

test("tells two companies by one name apart by their websites", async () => {
  web("https://www.zzvegaclaims.com/", ["Claims Adjuster", "Head of Marketing"], homes);
  assert.deepEqual(await compareNamesakes(mine, read), { is: "another", website: "https://www.zzvegaclaims.com/" });
});

test("leaves a board unread whenever it could be the same company", async () => {
  const verdict = async (website: string | null, titles: string[], pages: Record<string, string | null>, board = mine) => {
    web(website, titles, pages);
    return (await compareNamesakes(board, read)).is;
  };
  const other = ["Claims Adjuster"];
  assert.equal(await verdict("https://zzvega-alts.de/", other, homes), "same", "the same name in another country");
  assert.equal(await verdict("https://www.zzvegaclaims.com/", ["AI engineer", "Account Executive"], homes), "same", "the same jobs");
  assert.equal(await verdict("https://www.zzvegaclaims.com/", other, { ...homes, "www.zzvega-alts.com": `<a href="https://zzvegaclaims.com">Claims</a>` }), "same", "one site links to the other");
  assert.equal(await verdict(null, other, homes), "unknown", "no website");
  assert.equal(await verdict("https://www.zzvegaclaims.com/", other, { ...homes, "www.zzvegaclaims.com": null }), "unknown", "a website that doesn't load");
  assert.equal(await verdict("https://metamask.io/", other, { ...homes, "metamask.io": "" }), "unknown", "a website by another name");
  assert.equal(await verdict("https://careers-at-acme.com/", other, homes, { ...mine, name: "Careers" }), "unknown", "not a company's name");
});

test("reads the company's part of a domain, and compares job titles", () => {
  assert.deepEqual(["https://www.acme.co.uk/", "https://jobs.acme.com/", "https://acme.de/"].map(domainName), ["acme", "acme", "acme"]);
  assert.equal(sameJobs(["AI Engineer!", "Nurse"], ["ai engineer", "Driver", "Cook"]), true);
  assert.equal(sameJobs(["Nurse"], ["Driver"]), false);
  assert.equal(sameJobs([], ["Driver"]), false);
});

test("saves the two as separate companies", async () => {
  const job = (board: Board): ImportedJob => ({
    id: `ashby-${board.token}-1`, title: "Designer", company: board.name, source: "ashby", category: "design", type: null, salary: null, hiresIn: "Remote",
    applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(), teamZone: null, coreHours: null, description: [],
  });
  const other: Board = { ...mine, website: "https://www.zzvegaclaims.com/" };
  assert.equal(boardCompanySlug(other), "zzvegaclaims-com");
  assert.equal(boardCompanySlug({ name: "Florence", website: "https://www.care.nl/" }), "florence-care-nl");
  await saveBoardJobs(read.board, "commoncrawl", [job(read.board)]);
  // Read once under the shared company, as boards were before: it moves to its own.
  await saveBoardJobs(mine, "commoncrawl", [job(mine)]);
  await saveBoardJobs(other, "commoncrawl", [job(other)]);
  const companies = await prisma.company.findMany({ where: { name: "Zzvega" }, include: { jobs: true, boards: true }, orderBy: { slug: "asc" } });
  assert.deepEqual(companies.map((c) => [c.slug, c.websiteUrl, c.boards.map((b) => b.token), c.jobs.length]), [
    ["zzvega", null, ["zzvega"], 1], ["zzvegaclaims-com", "https://www.zzvegaclaims.com/", ["zzvegatech"], 1],
  ]);
});

after(async () => {
  await prisma.company.deleteMany({ where: { name: "Zzvega" } });
  await prisma.$disconnect();
});
