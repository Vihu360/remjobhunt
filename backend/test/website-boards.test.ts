import assert from "node:assert/strict";
import { test } from "node:test";
import { pageLinks, robotsAllow, robotsRules } from "../src/import/site-pages.ts";
import { boardOnPages, dueForLook, jobPostingCount, OTHER_SYSTEMS, ownCareerHosts, teamtailorOnOwnHost } from "../src/import/website-boards.ts";

test("reads the robots.txt rules meant for us, or for every robot", () => {
  const text = "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /*?\nDisallow: /admin/\nAllow: /admin/careers\n";
  const rules = robotsRules(text);
  assert.equal(robotsAllow(rules, "/"), true);
  assert.equal(robotsAllow(rules, "/careers"), true);
  assert.equal(robotsAllow(rules, "/search?q=x"), false);
  assert.equal(robotsAllow(rules, "/admin/users"), false);
  assert.equal(robotsAllow(rules, "/admin/careers"), true); // the longer Allow wins
  assert.equal(robotsAllow(robotsRules("User-agent: RemotejobsImporter\nDisallow: /\n"), "/"), false);
  assert.equal(robotsAllow(robotsRules("User-agent: *\nDisallow: /*.pdf$\n"), "/a.pdf"), false);
  assert.equal(robotsAllow(robotsRules("User-agent: *\nDisallow: /*.pdf$\n"), "/a.pdfx"), true);
  assert.equal(robotsAllow(robotsRules("User-agent: *\nDisallow:\n"), "/careers"), true);
});

test("finds careers links on a homepage", () => {
  const html = `<a href="/about">About</a><a href="/careers">Careers</a><a href="https://jobs.lever.co/acme">Open roles</a>`;
  assert.deepEqual(pageLinks(html, "https://acme.com/").map((l) => l.url), ["https://acme.com/about", "https://acme.com/careers", "https://jobs.lever.co/acme"]);
});

test("finds the board a company's pages point to, the most named one winning", () => {
  assert.deepEqual(boardOnPages([`<script src="https://boards.greenhouse.io/embed/job_board/js?for=sevenai"></script>`]), { ats: "greenhouse", token: "sevenai" });
  assert.deepEqual(boardOnPages([`<iframe src="https://acme.bamboohr.com/js/embed.js"></iframe>`]), { ats: "bamboohr", token: "acme" });
  assert.deepEqual(boardOnPages([`<a href="https://apply.workable.com/civica-uk-ltd-1/">Jobs</a>`]), { ats: "workable", token: "civica-uk-ltd-1" });
  const twoBoards = `<a href="https://jobs.lever.co/partner">Partner</a><a href="https://jobs.ashbyhq.com/acme">A</a><a href="https://jobs.ashbyhq.com/acme/123">B</a>`;
  assert.deepEqual(boardOnPages([twoBoards]), { ats: "ashby", token: "acme" });
  assert.equal(boardOnPages([`<a href="https://www.bamboohr.com/careers">BambooHR</a>`]), null);
});

test("counts jobs written into a page for Google's job search", () => {
  const html = `<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer"}</script><script type="application/ld+json">{"@type":"Organization"}</script>`;
  assert.equal(jobPostingCount(html), 1);
});

test("dead ends are not looked at again unless the website changes; others after 30 days", () => {
  const now = Date.parse("2026-12-18T00:00:00Z"), day = 86_400_000;
  const at = (outcome: string, website: string | null, daysAgo: number) => ({ outcome, website, checkedAt: new Date(now - daysAgo * day) });
  assert.equal(dueForLook(undefined, null, now), true);
  assert.equal(dueForLook(at("unreachable", "https://a.com", 400), "https://a.com", now), false);
  assert.equal(dueForLook(at("robots", "https://a.com", 1), "https://new-a.com", now), true); // website changed
  assert.equal(dueForLook(at("no-website", null, 400), "", now), false); // still none
  assert.equal(dueForLook(at("no-website", null, 1), "https://a.com", now), true); // has one now
  assert.equal(dueForLook(at("careers-page", "https://a.com", 10), "https://a.com", now), false);
  assert.equal(dueForLook(at("careers-page", "https://a.com", 31), "https://a.com", now), true);
});

test("scans a page with a huge unbroken block of text quickly", () => {
  const page = `<a href="https://acme.applytojob.com/apply">Jobs</a>`;
  assert.equal(OTHER_SYSTEMS.find(([, pattern]) => pattern.test(page))?.[0], "jazzhr");
  const huge = "a1b2c3d4".repeat(250_000);
  const started = performance.now();
  assert.equal(OTHER_SYSTEMS.some(([, pattern]) => pattern.test(huge)), false);
  boardOnPages([huge]);
  pageLinks(huge, "https://acme.com/");
  jobPostingCount(huge);
  assert.ok(performance.now() - started < 2000);
});

test("finds a Teamtailor board on the company's own address", () => {
  const links = pageLinks(`<a href="https://careers.acme.com/jobs">Careers</a><a href="https://careers.other.com/">Careers</a><a href="https://shop.acme.com/">Shop</a>`, "https://www.acme.com/");
  assert.deepEqual(ownCareerHosts(links, "https://www.acme.com/"), ["https://careers.acme.com"]);
  const html = `<link rel="stylesheet" href="https://assets-aws.teamtailor-cdn.com/assets/careersite.css">`;
  assert.deepEqual(teamtailorOnOwnHost({ url: "https://careers.acme.com/", html }), { ats: "teamtailor", token: "careers.acme.com" });
  assert.equal(teamtailorOnOwnHost({ url: "https://careers.acme.com/", html: "<p>Our Teamtailor story</p>" }), null);
  assert.equal(teamtailorOnOwnHost({ url: "https://www.acme.com/careers", html }), null);
});
