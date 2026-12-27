import assert from "node:assert/strict";
import { after, test } from "node:test";
import { prisma } from "../src/db.ts";
import type { ImportedJob } from "../src/import/ats.ts";
import type { Board } from "../src/import/companies.ts";
import { companySlug, saveBoardJobs } from "../src/import/save.ts";
import { withoutRemote } from "../src/import/titles.ts";

const NAME = "Work From Home Titles Company";
after(async () => {
  await prisma.company.deleteMany({ where: { slug: companySlug(NAME) } });
  await prisma.$disconnect();
});

test("work from home comes out of a title, wherever it is", () => {
  for (const [title, clean] of [
    ["Work From Home - Member Benefits Specialist", "Member Benefits Specialist"],
    ["Work From Home - Part-Time Member Benefits Specialist", "Part-Time Member Benefits Specialist"],
    ["Benefits Guidance Associate - Work From Home", "Benefits Guidance Associate"],
    ["Work-From-Home Life Insurance Agent | Boise", "Life Insurance Agent | Boise"],
    ["WFH Member Support Specialist", "Member Support Specialist"],
    ["Verification & Onboarding Operations Executive(WFH)", "Verification & Onboarding Operations Executive"],
    ["Sales Executive (WFH - Udon Thani)", "Sales Executive (Udon Thani)"],
    ["Sales Executive (WFH based in Maha Sarakham)", "Sales Executive (based in Maha Sarakham)"],
    ["Inside Sales Associate (Remote/WFH)", "Inside Sales Associate"],
    ["Scheduling Coordinator - Full Time (WORK FROM HOME!)", "Scheduling Coordinator - Full Time"],
    ["Customer Support Coordinator (Hourly Rated, Work From Home)", "Customer Support Coordinator (Hourly Rated)"],
    ["Commercial Financial Analyst - Work From Home | Day Shift", "Commercial Financial Analyst - Day Shift"],
    ["BCBA in Hinesville, GA: Work From Home, $55-$85/hr", "BCBA in Hinesville, GA: $55-$85/hr"],
    ["Work from home as an  Online English Tutor - Part Time", "Online English Tutor - Part Time"],
    ["Work from home opportunity: Bilingual Representative", "Bilingual Representative"],
  ]) assert.equal(withoutRemote(title), clean);
});

test("remote comes out of a title when it only says where the job is done", () => {
  for (const [title, clean] of [
    ["Fully Remote - Client Advocacy Lead Trainee", "Client Advocacy Lead Trainee"],
    ["Remote - Client Relations Manager Trainee", "Client Relations Manager Trainee"],
    ["Remote Therapist - Oregon", "Therapist - Oregon"],
    ["Project Manager (Remote)", "Project Manager"],
    ["Account Executive (Remote, UK-Based)", "Account Executive (UK-Based)"],
    ["Data Partnerships Manager (Remote - US)", "Data Partnerships Manager (US)"],
    ["Implementation Specialist (Remote LATAM or US)", "Implementation Specialist (LATAM or US)"],
    ["DevOps Engineer - Remote, Latin America", "DevOps Engineer - Latin America"],
    ["DevOps Engineer - Latin America, Remote", "DevOps Engineer - Latin America"],
    ["Senior Platform Engineer - US Remote", "Senior Platform Engineer - US"],
    ["CRM Admin - Remote in Germany", "CRM Admin - Germany"],
    ["Software Engineer - C++ on Linux - Fully remote", "Software Engineer - C++ on Linux"],
    ["Compliance Manager – 100% Remote – Job Code 83517074", "Compliance Manager – Job Code 83517074"],
    ["Reports Auditor - Full Remote", "Reports Auditor"],
    ["IGA Engineer (Remote in the US)", "IGA Engineer (US)"],
    ["AI Engineer - Remote (Spain)", "AI Engineer (Spain)"],
    ["Part-Time Remote BCBA, Arlington, VA", "Part-Time BCBA, Arlington, VA"],
    ["Director of Marketing--Remote", "Director of Marketing"],
  ]) assert.equal(withoutRemote(title), clean);
});

test("remote stays when it's part of the job, or the job isn't only remote", () => {
  for (const title of ["Remote Support Engineer", "Remote Sensing Scientist", "Remote-First Recruiter", "Verfahrenstechniker für den Remote-Service", "Utah Remote Online Notary",
    "Technical Animator – Remote or On-Site", "Sales Lead (Hybrid/Remote)", "Head of Remote", "Software Engineer (Remote Eligible)", "Remote", "Remote Jobs", "Remotely Operated Vehicle Pilot"]) {
    assert.equal(withoutRemote(title), title);
  }
});

test("a title is left alone when the words mean something else, or little else is in it", () => {
  for (const title of ["Work From Home", "Work From Home Opportunity", "Remote Work From Home Jobs", "Designer - 2 days WFH", "Work at Home Depot", "Home Health Aide", "Homework Tutor"]) {
    assert.equal(withoutRemote(title), title);
  }
});

test("only a job that shows as remote is saved without it", async () => {
  const board: Board = { name: NAME, ats: "lever", token: "zz-wfh-titles" };
  const job = (id: string, workplace: ImportedJob["workplace"]): ImportedJob => ({
    id: `lever-${board.token}-${id}`, title: "Work From Home - Benefits Specialist", company: NAME, source: "lever", category: "sales",
    type: null, salary: null, hiresIn: "Remote", applyUrl: "https://example.com/apply", postedAt: new Date().toISOString(),
    teamZone: null, coreHours: null, description: [], workplace,
  });
  await saveBoardJobs(board, "curated", [job("a", "remote"), job("b", "onsite")]);
  const saved = await prisma.job.findMany({ where: { board: { token: board.token } }, orderBy: { publicId: "asc" }, select: { title: true } });
  assert.deepEqual(saved.map((j) => j.title), ["Benefits Specialist", "Work From Home - Benefits Specialist"]);
});
