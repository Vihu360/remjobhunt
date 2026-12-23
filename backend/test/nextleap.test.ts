import assert from "node:assert/strict";
import { test } from "node:test";
import { dayMonth, parseList } from "../src/import/nextleap.ts";

const now = Date.parse("2026-12-18T12:00:00Z");
const card = (posted: string) => ({
  title: { text: "Product Designer (PLG)", subText: "Zendesk" },
  callouts: [{ text: { text: "Pune" } }, { text: { text: "Full-time" } }, { text: { text: "Not Applicable" } }],
  cardAction: { uri: "/jobs/ui-ux-design/product-designer-plg-zendesk/ofuiqmvc" },
  footNote: { text: { text: "Posted On:", subText: posted } },
});

test("reads 'day month' dates into the latest past year", () => {
  assert.equal(new Date(dayMonth("16 Dec", now)!).toISOString(), "2026-12-16T00:00:00.000Z");
  assert.equal(new Date(dayMonth("3 Jan", now)!).toISOString(), "2026-01-03T00:00:00.000Z");
  assert.equal(new Date(dayMonth("25 Dec", now)!).toISOString(), "2025-12-25T00:00:00.000Z");
  assert.equal(dayMonth("soon", now), null);
});

test("reads company, title, place and type from a list card", () => {
  const [job] = parseList({ list: [card("16 Dec"), card("")] }, now);
  assert.equal(parseList({ list: [card("16 Dec"), card("")] }, now).length, 1);
  assert.equal(job.id, "nextleap-ofuiqmvc");
  assert.equal(job.company, "Zendesk");
  assert.equal(job.title, "Product Designer (PLG)");
  assert.equal(job.hiresIn, "Pune");
  assert.equal(job.type, "Full-time");
  assert.equal(job.source, "nextleap");
});
