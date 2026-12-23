import assert from "node:assert/strict";
import { test } from "node:test";
import { NOT_A_JOB } from "../src/import/ats.ts";
import { periodInLabel, plausiblePay, salary } from "../src/import/http.ts";
import { parsePay } from "../src/import/wellfound.ts";

test("a unit written once covers both ends of a pay range", () => {
  assert.deepEqual(parsePay("$75-85K"), { min: 75_000, max: 85_000, currency: "USD", period: "year" });
  assert.deepEqual(parsePay("$120k – $150k"), { min: 120_000, max: 150_000, currency: "USD", period: "year" });
  assert.deepEqual(parsePay("$90,000 - $110,000"), { min: 90_000, max: 110_000, currency: "USD", period: "year" });
  assert.equal(parsePay(null as any), null);
});

test("posts that only collect CVs are not jobs", () => {
  for (const title of ["General Application", "Join our Talent Community", "Open application - Engineering", "Future Opportunities"]) assert.ok(NOT_A_JOB.test(title), title);
  for (const title of ["Senior Engineer", "Application Security Engineer", "Talent Acquisition Partner"]) assert.ok(!NOT_A_JOB.test(title), title);
});

test("free-text pay ignores bracket notes, words starting with M, and pay in several currencies", () => {
  assert.deepEqual(parsePay("(Grade 4) GBP £54,920 gross per annum"), { min: 54_920, max: 54_920, currency: "GBP", period: "year" });
  assert.equal(parsePay("(Grade 2) Greece EUR 70,726, India INR 3,527,828, Kenya KSH 9,202,528, Malaysia MYR 260,477, UK GBP £77,795"), null);
  assert.deepEqual(parsePay("EUR 60,000 - 70,000 per year"), { min: 60_000, max: 70_000, currency: "EUR", period: "year" });
  assert.equal(parsePay("$40k – $900k"), null);
  assert.deepEqual(parsePay("$1.2M"), { min: 1_200_000, max: 1_200_000, currency: "USD", period: "year" });
});

test("a range's name gives its period when the board has no field for it", () => {
  assert.deepEqual(salary(21, 23, "USD", "year", "Hourly Expected Pay Range"), { min: 21, max: 23, currency: "USD", period: "hour" });
  assert.equal(periodInLabel("SF Bay Area Hourly Rate"), "hour");
  assert.equal(periodInLabel("Monthly salary"), "month");
  assert.equal(periodInLabel("Annual Base Salary Range:"), "year");
  assert.equal(periodInLabel("Compensation Range"), null);
});

test("pay too small or too large for its period is corrected", () => {
  const usd = (min: number, max: number, period: "year" | "month" | "hour") => ({ min, max, currency: "USD", period });
  // An hourly wage under an "annual" name, and one under no name.
  assert.deepEqual(salary(39.15, 46.06, "USD", "year", "Annual base salary range (excluding bonus):"), usd(39.15, 46.06, "hour"));
  assert.deepEqual(plausiblePay(usd(62.5, 86.54, "year")), usd(62.5, 86.54, "hour"));
  // A salary written in thousands.
  assert.deepEqual(plausiblePay(usd(190, 290, "year")), usd(190_000, 290_000, "year"));
  assert.deepEqual(plausiblePay(usd(4_000, 6_000, "year")), usd(4_000, 6_000, "month"));
  // A salary filed as hourly.
  assert.deepEqual(plausiblePay(usd(36_000, 59_000, "hour")), usd(36_000, 59_000, "year"));
  assert.deepEqual(plausiblePay(usd(120_000, 160_000, "year")), usd(120_000, 160_000, "year"));
});

test("placeholder pay is dropped, and other currencies keep their own sizes", () => {
  assert.equal(salary(0.01, 0.01, "USD", "year"), null);
  assert.equal(salary(1, 2, "USD", "year"), null);
  assert.equal(salary(1, 1, "INR", "year"), null);
  assert.equal(salary(2_000, 500_000, "USD", "month"), null);
  assert.equal(salary(25, 2_500, "USD", "hour"), null);
  assert.deepEqual(plausiblePay({ min: 600, max: 900, currency: "JPY", period: "year" }), { min: 600, max: 900, currency: "JPY", period: "year" });
  assert.deepEqual(plausiblePay({ min: 1_200_000, max: 1_800_000, currency: "INR", period: "year" }), { min: 1_200_000, max: 1_800_000, currency: "INR", period: "year" });
});
