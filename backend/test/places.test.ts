import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { prisma, seedPlaces } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { companySlug, saveBoardJobs } from "../src/import/save.ts";
import { clearCached } from "../src/insights.ts";
import { clearCaches, searchJobs } from "../src/jobs.ts";
import { cityPlace, countryPlace, places } from "../src/places.ts";

// Runs against the database in DATABASE_URL, with made-up companies in a made-up town, removed afterwards.
const TOWN = "Zzyzxville";
const boards = Array.from({ length: 5 }, (_, i): Board => ({ name: `Places Test Company ${i}`, ats: "lever", token: `zz-places-${i}` }));
const jobOf = (board: Board, id: string, hiresIn: string): ImportedJob => ({
  id: `lever-${board.token}-${id}`, title: `Role ${id}`, company: board.name, source: "lever", category: "engineering",
  type: null, salary: null, hiresIn, workplace: "onsite", applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(),
  teamZone: null, coreHours: null, description: [],
});
const cityNames = async (id: string) => (await prisma.jobCity.findMany({ where: { job: { publicId: id } }, include: { city: true } })).map((l) => `${l.city.countryCode} ${l.city.slug}`).sort();
const forget = () => { clearCached(); clearCaches(); };

before(() => seedPlaces());
after(async () => {
  await prisma.company.deleteMany({ where: { slug: { in: boards.map((b) => companySlug(b.name)) } } });
  await prisma.city.deleteMany({ where: { slug: "zzyzxville" } });
  await prisma.$disconnect();
});

test("an import links each job to its cities, and boards may name the same new city at once", async () => {
  await Promise.all(boards.map((board) => saveBoardJobs(board, "curated", [
    jobOf(board, "town", `${TOWN}, France`), jobOf(board, "none", "France"), jobOf(board, "two", `${TOWN}, France; London, UK`),
  ])));
  assert.deepEqual(await cityNames("lever-zz-places-0-town"), ["FR zzyzxville"]);
  assert.deepEqual(await cityNames("lever-zz-places-0-two"), ["FR zzyzxville", "GB london"]);
  assert.deepEqual(await cityNames("lever-zz-places-0-none"), []);
  assert.equal(await prisma.city.count({ where: { slug: "zzyzxville" } }), 1);
});

test("the city, its country and the job list agree, and jobs without a city are counted", async () => {
  forget();
  const city = await cityPlace("france", "zzyzxville");
  assert.equal(city?.name, TOWN);
  assert.equal(city.jobs, 10);
  assert.equal(city.companies, 5);
  assert.equal(city.hiring.length, 5);
  assert.equal((await searchJobs({ city: "FR-zzyzxville", sort: "newest", limit: 5 })).total, 10);
  const country = await countryPlace("france");
  assert.ok(country && country.withoutCity >= 5 && country.withoutCity < country.jobs);
  assert.equal((await searchJobs({ city: "FR-none", sort: "newest", limit: 5 })).total, country.withoutCity);
  assert.ok(country.cities.some((c) => c.slug === "zzyzxville"));
  const all = await places();
  assert.ok(all.continents.some((c) => c.id === "europe" && c.jobs >= 15));
  assert.equal(await countryPlace("atlantis"), null);
  assert.equal(await cityPlace("france", "nowhere"), null);
});

test("a job that moves leaves its old city, and a city needs five companies for a page", async () => {
  await saveBoardJobs(boards[0], "curated", [jobOf(boards[0], "town", "Berlin, Germany"), jobOf(boards[0], "none", "France")]);
  assert.deepEqual(await cityNames("lever-zz-places-0-town"), ["DE berlin"]);
  forget();
  assert.equal(await cityPlace("france", "zzyzxville"), null);
});
