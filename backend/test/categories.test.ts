import assert from "node:assert/strict";
import { test } from "node:test";
import { guessCategory } from "../src/import/text.ts";

const cases: [string, string, string?][] = [
  ["Senior Software Engineer", "engineering"],
  ["Security Engineer", "engineering"],
  ["Staff Data Scientist", "data"],
  ["Machine Learning Engineer", "data"],
  ["Senior Product Manager", "product"],
  ["Product Designer", "design"],
  ["Account Executive", "sales"],
  ["Growth Marketing Manager", "marketing"],
  ["Customer Support Specialist", "support"],
  ["Senior Accountant", "finance"],
  ["Corporate Counsel", "finance"],
  ["Technical Recruiter", "people"],
  ["Registered Nurse - ICU", "healthcare"],
  ["Pharmacy Technician", "healthcare"],
  ["Elementary School Teacher", "education"],
  ["Line Cook", "hospitality"],
  ["Barista", "hospitality"],
  ["Sales Associate", "retail"],
  ["OluKai Retail Associate - Lahaina", "retail"],
  ["CDL Truck Driver", "logistics"],
  ["Warehouse Associate", "logistics"],
  ["Mechanical Engineer", "hardware"],
  ["Data Center Infrastructure Design Engineer", "hardware"],
  ["Research Scientist, Biology", "science"],
  ["Machine Operator - 2nd Shift", "manufacturing"],
  ["HVAC Technician", "trades"],
  ["Maintenance Technician", "trades"],
  ["Security Officer", "security"],
  ["Property Manager", "realestate"],
  ["Executive Assistant", "operations"],
  ["Chief Happiness Wizard", "other"],
  ["Associate", "finance", "Finance & Accounting"],
];

test("sorts titles into the site's categories", () => {
  for (const [title, expected, department] of cases) assert.equal(guessCategory(title, department), expected, title);
});
