import assert from "node:assert/strict";
import { test } from "node:test";
import { ownJobLinks, ownSiteJob } from "../src/import/own-site.ts";

const base = { company: "Acme Water", source: "website" as const };
const page = (body: string) => `<html><nav><a href="/careers/">Careers</a></nav>${body}<footer>Cookies</footer></html>`;

test("finds the job pages a careers page links to, each once", () => {
  const links = ownJobLinks(page(`
    <a href="/career/project-engineer/">Project Engineer</a> <a href="https://acme.com/career/project-engineer/?from=list">Apply</a>
    <a href="https://acme.com/career/">All</a> <a href="/news/career-day/">News</a> <a href="https://other.com/jobs/driver">Elsewhere</a>`), "https://acme.com/owcareers/");
  assert.deepEqual([...links], [["project-engineer", "https://acme.com/career/project-engineer/"]]);
});

test("reads a job from a WordPress page: title, date, place and words, without the footer", () => {
  const job = ownSiteJob(page(`<script type="application/ld+json">{"@graph":[{"@type":"WebPage","datePublished":"2026-11-20T09:48:12+00:00"}]}</script>
    <article class="post career job-location-hungary job-type-engineering"><h1 class="entry-title">Mechanical Engineer, Gurugram &#8211; INDIA</h1>
    <div class="entry-content"><p>Prepare drawings.</p><ul><li>AutoCAD</li></ul></div></article>`), "https://acme.com/career/m/", "m", "acme.com/careers/", base)!;
  assert.equal(job.id, "website-acme.com%2Fcareers%2F-m");
  assert.equal(job.title, "Mechanical Engineer, Gurugram – INDIA");
  assert.equal(job.postedAt, "2026-11-20T09:48:12.000Z");
  assert.equal(job.hiresIn, "Hungary");
  assert.equal(job.workplace, "onsite");
  assert.deepEqual(job.description, ["Prepare drawings.", "• AutoCAD"]);
});

test("a JobPosting's own details win, and a page without a date is left out", () => {
  const ld = { "@type": "JobPosting", title: "Designer", datePosted: "2026-12-01", description: "<p>Draw.</p>", jobLocationType: "TELECOMMUTE", jobLocation: { address: { addressLocality: "Paris", addressCountry: "FR" } } };
  const job = ownSiteJob(page(`<script type="application/ld+json">${JSON.stringify(ld)}</script><h1>Join us</h1>`), "https://acme.com/jobs/d", "d", "acme.com/jobs", base)!;
  assert.deepEqual([job.title, job.hiresIn, job.workplace, job.description], ["Designer", "Paris, FR", "remote", ["Draw."]]);
  assert.equal(ownSiteJob(page("<h1>Benefits</h1>"), "https://acme.com/careers/benefits", "benefits", "acme.com/jobs", base), null);
});
