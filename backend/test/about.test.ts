import assert from "node:assert/strict";
import { test } from "node:test";
import { metaDescription, websiteOf } from "../src/import/about.ts";

test("keeps a company's own website, as its home page", () => {
  assert.equal(websiteOf("https://www.metabase.com/about?x=1"), "https://www.metabase.com/");
  assert.equal(websiteOf("http://www.saviynt.com"), "http://www.saviynt.com/");
});

test("skips hiring systems, social profiles, page assets and bad addresses", () => {
  for (const url of [
    "https://jobs.lever.co/acme", "https://www.linkedin.com/company/acme", "https://fonts.googleapis.com/css",
    "https://cdn.acme.com/x.js", "https://www.ycombinator.com/companies/acme", "javascript:alert(1)", "not a url", null,
  ]) assert.equal(websiteOf(url), null, String(url));
});

test("reads what a page says about the company", () => {
  const page = `<meta name="description" content="Tulip is a composable platform manufacturers use to build apps &amp; more.">`;
  assert.equal(metaDescription(page), "Tulip is a composable platform manufacturers use to build apps & more.");
  // Falls back to the share description when the plain one only lists jobs.
  assert.equal(
    metaDescription(`<meta name="description" content="Job openings at Acme"><meta property="og:description" content="Acme builds the payroll software that small shops run on.">`),
    "Acme builds the payroll software that small shops run on.",
  );
});

test("decodes text a site encoded twice", () => {
  assert.equal(
    metaDescription(`<meta name="description" content="CreatorIQ powers the world&amp;rsquo;s leading brands&amp;mdash;safely.">`),
    "CreatorIQ powers the world’s leading brands—safely.",
  );
});

test("ignores descriptions that only point at the jobs", () => {
  for (const text of ["Job openings at Gridline", "Constructor Jobs", "Take a look at the current openings at Akinox Solutions, Inc. today", "Short."]) {
    assert.equal(metaDescription(`<meta name="description" content="${text}">`), null, text);
  }
});
