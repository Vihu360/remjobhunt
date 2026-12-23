import assert from "node:assert/strict";
import { test } from "node:test";
import { splitSearch, toTsQueries } from "../src/jobs.ts";

test("one search word is a prefix, with no phrase", () => {
  assert.deepEqual(toTsQueries("Python"), { words: "python:*", phrase: null });
  assert.equal(toTsQueries("  !! "), null);
});

test("several words are searched for together and as a phrase", () => {
  assert.deepEqual(toTsQueries("video editor"), { words: "video:* & editor:*", phrase: "video:* <-> editor:*" });
  assert.deepEqual(toTsQueries("Front-end eng"), { words: "front:* & end:* & eng:*", phrase: "front:* <-> end:* <-> eng:*" });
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
