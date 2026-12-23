import assert from "node:assert/strict";
import { test } from "node:test";
import { splitSearch, toTsQuery } from "../src/jobs.ts";

test("one search word may be anywhere in the job", () => {
  assert.equal(toTsQuery("Python"), "python:*");
  assert.equal(toTsQuery("  !! "), null);
});

test("several words must be in the title, company or location, or side by side in the text", () => {
  assert.equal(toTsQuery("video editor"), "(video:*AB & editor:*AB) | (video:* <-> editor:*)");
  assert.equal(toTsQuery("Front-end eng"), "(front:*AB & end:*AB & eng:*AB) | (front:* <-> end:* <-> eng:*)");
});

test("places in a search are read as where the job is", () => {
  const parts = (q: string) => { const p = splitSearch(q); return { text: p.text.join(" "), countries: p.countries, regions: p.regions, remote: p.remote, worldwide: p.worldwide }; };
  assert.deepEqual(parts("sales germany"), { text: "sales", countries: ["DE"], regions: [], remote: false, worldwide: false });
  assert.deepEqual(parts("remote designer Europe"), { text: "designer", countries: [], regions: ["europe"], remote: true, worldwide: false });
  assert.deepEqual(parts("product manager london"), { text: "product manager", countries: ["GB"], regions: [], remote: false, worldwide: false });
  assert.deepEqual(parts("engineer new york"), { text: "engineer", countries: ["US"], regions: [], remote: false, worldwide: false });
  assert.deepEqual(parts("support south africa").countries, ["ZA"]);
  assert.deepEqual(parts("engineer worldwide"), { text: "engineer", countries: [], regions: [], remote: false, worldwide: true });
  assert.deepEqual(parts("data engineer us").countries, ["US"]);
});

test("ordinary words stay text", () => {
  for (const q of ["video editor", "data scientist", "head of marketing", "react native", "go developer", "ai engineer", "it support"]) {
    const p = splitSearch(q);
    assert.equal(p.text.join(" "), q, q);
    assert.equal(p.countries.length + p.regions.length, 0, q);
  }
});
