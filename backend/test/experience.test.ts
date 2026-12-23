import assert from "node:assert/strict";
import { test } from "node:test";
import { experienceYears, isInternship } from "../src/import/experience.ts";

test("internships are told from jobs by title or type, in several languages", () => {
  for (const [title, type] of [
    ["Software Engineer Intern", "Full-time"], ["Marketing Internship, Summer 2027", null], ["Analyst - Co-op/Internship", null],
    ["Praktikum im Bereich Online Marketing (m/w/d)", null], ["Stagiaire Consultant (H/F)", null], ["Estágio Administrativo", null],
    ["Customer Service Assistant", "Part-Time Intern"], ["Développeur web", "Stage de fin d'études"], ["Analyst", "INTERN"],
  ] as const) assert.equal(isInternship(title, type), true, title);
  for (const [title, type] of [
    ["Internal Auditor", null], ["International Sales Manager", "International Contractor"], ["Stage Manager", "Full-time"],
    ["Internship Program Manager", null], ["Internship Coordinator", "Full-time"], ["Cooperative Banker", null], ["Internist", null],
  ] as const) assert.equal(isInternship(title, type), false, title);
});

test("the years a job asks for are read from its description", () => {
  const cases: [string, number | null][] = [
    ["• 5+ years of experience with Golang", 5],
    ["• 2–3 years of experience in a coordination role", 2],
    ["• At least 3 years of hands-on experience repairing equipment", 3],
    ["Minimum of five (5) years of relevant experience", 5],
    ["three (3) to five (5) years of sales experience", 3],
    ["• 3+ years in product sales, solution engineering", 3],
    ["• 0–2 years of experience in telecalling", 0],
    ["Up to 2 years of experience", 0],
    ["• 18 months of experience in retail", 1],
    ["You have 10+ years of software engineering experience, including 5+ years in Go", 10],
    ["No prior experience required, we train you", 0],
    ["• 5+ years of experience in sales\n• 2+ years of experience with Salesforce", 5],
    ["• 2+ years of SaaS experience preferred\n• 4+ years of sales experience", 4],
    ["• 2+ years of SaaS experience preferred", 2],
    ["We have 15 years of experience in fintech.", null],
    ["Our team brings 12 years of experience. You have 4 years of experience in design.", 4],
    ["For more than 100 years, Otterbein has provided housing with experience", null],
    ["• 18+ years old with a high school diploma", null],
    ["• Must be 21 years of age, experience welcome", null],
    ["• Children primarily ages 3–17 years", null],
    ["Over the next 2 years you will gain experience", null],
    ["A 2 year contract", null],
    ["• 5+ years of experience in business operations", 5],
    ["• 6–8 years of combined experience in product management", 6],
    ["• 5/7 years of progressive experience in Finance", 5],
    ["• Master’s degree with 12+ yrs. Of experience", 12],
    ["Experience at scale. 5+ years in Revenue Systems", 5],
    ["An experienced leader. You have 8+ years in B2B SaaS roles", 8],
    ["• 12+ years producing events", 12],
    ["Algorithm work, with more than 2 years of experience applying models", 2],
    ["With more than 15 years of experience, Acme leads the market", null],
    ["A global brand, backed by over 15 years of industry experience", null],
    ["• SaaS experience not required", null],
    ["No experience required\n• 2+ years of experience in sales", 2],
    ["", null],
  ];
  for (const [text, years] of cases) assert.equal(experienceYears("Engineer", text), years, text);
});

test("a title can say it: years, or entry level when the description gives none", () => {
  assert.equal(experienceYears("Java Developer (4-6 years)", ""), 4);
  assert.equal(experienceYears("Junior Designer", ""), 0);
  assert.equal(experienceYears("Junior Designer", "• 1+ years of experience in design"), 1);
  assert.equal(experienceYears("Senior Designer", ""), null);
  assert.equal(experienceYears("Principal Consultant", "No experience required with our tools"), null);
});
