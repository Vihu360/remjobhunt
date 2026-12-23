import assert from "node:assert/strict";
import { test } from "node:test";
import { needsReading, parseCompanyPage, sitemapEntries } from "../src/import/remjobs.ts";

test("reads a remjobs company page's name, website and job titles", () => {
  const graph = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", name: "advengers" },
    { "@type": "Organization", name: "Advengers &amp; Co", url: "https://advengers.gr" },
    { "@type": "ItemList", itemListElement: [{ name: "Designer" }, { name: "Copywriter" }, { name: "Designer" }] },
  ] };
  const html = `<script type="application/ld+json">${JSON.stringify(graph)}</script>`;
  assert.deepEqual(parseCompanyPage(html), { name: "Advengers & Co", website: "https://advengers.gr", titles: ["Designer", "Copywriter"] });
  assert.deepEqual(parseCompanyPage("<html></html>"), { name: null, website: null, titles: [] });
});

test("reads sitemap pages with their last-changed time", () => {
  const xml = `<urlset><url><loc>https://www.remjobs.works/company/0x-labs</loc><lastmod>2026-11-30T00:00:00.000Z</lastmod></url>`
    + `<url><loc>https://www.remjobs.works/company/a&amp;b</loc></url></urlset>`;
  assert.deepEqual(sitemapEntries(xml), [
    { url: "https://www.remjobs.works/company/0x-labs", changed: Date.parse("2026-11-30T00:00:00.000Z") },
    { url: "https://www.remjobs.works/company/a&b", changed: null },
  ]);
});

test("reads only new pages and pages changed since the last read", () => {
  const now = Date.parse("2026-12-18T00:00:00Z"), day = 86_400_000;
  assert.equal(needsReading(now - 50 * day, undefined, now), true); // never read
  assert.equal(needsReading(now - 2 * day, now - day, now), false); // unchanged since read
  assert.equal(needsReading(now - day, now - 2 * day, now), true); // changed after read
  assert.equal(needsReading(null, now - 10 * day, now), false); // no date: wait 30 days
  assert.equal(needsReading(null, now - 31 * day, now), true);
});
