import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import { getJob } from "../src/jobs.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { linksForJobs, ownLinksLeft, saveOwnLinks, sitemapUrls } from "../src/import/own-links.ts";
import { companySlug, saveBoardJobs } from "../src/import/save.ts";

const UUID = "8db03f4d-61ca-4dad-9db0-a71120df5e45";

test("links on the company's site are matched to jobs by id", () => {
  const found = linksForJobs([
    "https://www.acme.com/careers/designer-8404642?utm_source=x#top",
    `http://careers.acme.com/jobs/${UUID}`,
    "https://acme.com/fr/careers/designer/8404642-long-address-in-another-language",
  ], ["8404642", UUID], ["acme.com"]);
  assert.deepEqual([...found], [["8404642", "https://www.acme.com/careers/designer-8404642"], [UUID, `https://careers.acme.com/jobs/${UUID}`]]);
});

test("links that aren't surely the job's own page are left out", () => {
  const none = (url: string, ids = ["8404642", "8404643", "71"]) => assert.equal(linksForJobs([url], ids, ["acme.com"]).size, 0, url);
  none("https://job-boards.greenhouse.io/acme/jobs/8404642"); // The hiring system.
  none("https://other.com/jobs/8404642"); // Another site.
  none("https://notacme.com/jobs/8404642");
  none("https://acme.com/go?to=https%3A%2F%2Fboards.greenhouse.io%2Facme%2Fjobs%2F8404642"); // Only leads to it.
  none("https://acme.com/jobs/18404642"); // Another number holding the id.
  none("https://acme.com/blog/71"); // Too short to be sure.
  none("https://acme.com/compare/8404642/8404643"); // Two jobs.
  none("javascript:alert(8404642)");
});

test("a sitemap's addresses are read", () => {
  assert.deepEqual(sitemapUrls("<urlset><url><loc> https://acme.com/a?x=1&amp;y=2 </loc></url><url><loc><![CDATA[https://acme.com/b]]></loc></url></urlset>"), ["https://acme.com/a?x=1&y=2", "https://acme.com/b"]);
});

// Runs against the database in DATABASE_URL, with a made-up company that it removes afterwards.
const board: Board = { name: "Own Links Test Company", ats: "greenhouse", token: "zz-own-links" };
const applyUrl = "https://job-boards.greenhouse.io/zz-own-links/jobs/8404642";
const job: ImportedJob = {
  id: "greenhouse-zz-own-links-8404642", title: "Designer", company: board.name, source: "greenhouse", category: "design",
  type: null, salary: null, hiresIn: "Remote", applyUrl, postedAt: new Date().toISOString(), teamZone: null, coreHours: null, description: [],
};
after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(board.name) } });
  await prisma.$disconnect();
});

test("the company's link is shown first, kept by imports, and gives way to the board's when it goes", async () => {
  const own = "https://acme.com/careers/8404642";
  const { companyId } = await saveBoardJobs(board, "curated", [job]);
  const shownLink = async () => (await getJob(job.id))?.applyUrl;
  assert.equal(await shownLink(), applyUrl);

  const before = await ownLinksLeft();
  await prisma.company.update({ where: { id: companyId }, data: { websiteUrl: "https://acme.com/" } });
  assert.equal(await ownLinksLeft(), before + 1, "due once it has a website");

  await saveOwnLinks(companyId, new Map([["8404642", own]]));
  assert.equal(await shownLink(), own);
  assert.equal(await ownLinksLeft(), before, "not due again today");
  await saveBoardJobs(board, "curated", [{ ...job, title: "Senior Designer" }]);
  assert.equal(await shownLink(), own, "an import leaves it alone");
  assert.equal((await prisma.job.findUnique({ where: { publicId: job.id } }))!.applyUrl, applyUrl, "both are saved");

  await saveOwnLinks(companyId, null);
  assert.equal(await shownLink(), own, "a site that couldn't be read says nothing");
  await saveOwnLinks(companyId, new Map());
  assert.equal(await shownLink(), applyUrl, "back to the board's link");
});
