import assert from "node:assert/strict";
import { test } from "node:test";
import { citiesOf, parseLocation, regionsOf } from "../src/geo.ts";

const cases: [string, { anywhere?: boolean; countries?: string[]; regions?: string[] }][] = [
  ["Remote - US", { countries: ["US"] }],
  ["Remote, Canada; Remote, Poland", { countries: ["CA", "PL"] }],
  ["San Francisco, CA; New York, NY or Remote", { countries: ["US"] }],
  ["Remote (EMEA)", { regions: ["emea"] }],
  ["Anywhere in the World", { anywhere: true }],
  ["Remote", { anywhere: true }],
  ["Remote, New Mexico", { countries: ["US"] }],
  ["Remote - NA", { regions: ["north-america"] }],
  ["Bangalore, India - Remote", { countries: ["IN"] }],
  ["France (Remote)", { countries: ["FR"] }],
  ["United Kingdom", { countries: ["GB"] }],
  ["Remote - OH; Remote - OK", { countries: ["US"] }],
  ["Remote - DC; Remote - VA", { countries: ["US"] }],
  ["Dover, DE", { countries: ["US"] }],
  ["Remote - Germany", { countries: ["DE"] }],
  ["Remote, KSA", { countries: ["SA"] }],
  ["Toronto, ON", { countries: ["CA"] }],
  ["NL-Netherlands-Remote; DE-Germany-Remote", { countries: ["DE", "NL"] }],
  ["Remote — Worldwide", { anywhere: true }],
];

for (const [text, want] of cases) {
  test(text, () => {
    const got = parseLocation(text);
    assert.equal(got.anywhere, want.anywhere ?? false);
    assert.deepEqual(got.countries, want.countries ?? []);
    if (want.regions) assert.deepEqual(got.regions, want.regions);
  });
}

test("a country belongs to its regions", () => {
  assert.deepEqual(regionsOf("DE").sort(), ["emea", "europe"]);
  assert.deepEqual(regionsOf("MX").sort(), ["americas", "latin-america", "north-america"]);
});

test("reads US-only places, AMER and remote-only phrasing", () => {
  assert.deepEqual(parseLocation("Remote - US: Select locations").countries, ["US"]);
  assert.deepEqual(parseLocation("Remote, AMER").regions, ["americas"]);
  assert.deepEqual(parseLocation("Remote (West Coast)").countries, ["US"]);
  assert.deepEqual(parseLocation("Pacific Time Zone (Remote)").countries, ["US"]);
  assert.deepEqual(parseLocation("District of Columbia").countries, ["US"]);
  assert.equal(parseLocation("100% Remote").anywhere, true);
  assert.equal(parseLocation("Remote HQ").anywhere, false);
  assert.equal(parseLocation("Remote - East Coast").anywhere, false);
});

test("worldwide words next to a country stay limited to that country", () => {
  assert.deepEqual(parseLocation("Remote - US: All locations"), { anywhere: false, countries: ["US"], regions: [] });
  assert.deepEqual(parseLocation("Anywhere in the US"), { anywhere: false, countries: ["US"], regions: [] });
  assert.equal(parseLocation("Worldwide (US preferred)").anywhere, true);
  assert.equal(parseLocation("Global").anywhere, true);
});

test("uses current country codes, not withdrawn ones with the same name", () => {
  assert.deepEqual(parseLocation("Benin").countries, ["BJ"]);
  assert.deepEqual(parseLocation("Serbia").countries, ["RS"]);
  assert.deepEqual(parseLocation("Vietnam").countries, ["VN"]);
  assert.deepEqual(parseLocation("Germany").countries, ["DE"]);
});

test("the cities a location names, without its states, countries and office words", () => {
  const places: [string, string[]][] = [
    ["Remote - US; Toronto, ON", ["Toronto"]],
    ["Costa Mesa, California, United States", ["Costa Mesa"]],
    ["UK - London; NL - Amsterdam", ["London", "Amsterdam"]],
    ["New York City, NY", ["New York"]],
    ["NYC; SF", ["New York", "San Francisco"]],
    ["Washington, D.C", ["Washington, D.C."]],
    ["Hybrid, London, London, City of", ["London"]],
    ["Houston TX (On-site, full-time)", ["Houston"]],
    ["Dublin 24, Leinster", ["Dublin"]],
    ["Hyderabad India", ["Hyderabad"]],
    ["MISSISSAUGA, Ontario", ["Mississauga"]],
    ["Salt Lake City, UT or Remote", ["Salt Lake City"]],
    ["Remote, New York, United States", []],
    ["California, United States", []],
    ["Remote (EMEA)", []],
    ["San Francisco Bay Area", []],
    ["Anywhere in UK", []],
    ["Singapore", []],
  ];
  for (const [text, cities] of places) assert.deepEqual(citiesOf(text), cities, text);
});
