import assert from "node:assert/strict";
import { test } from "node:test";
import { citiesOf, continentOf, COUNTRIES, parseLocation, placesOf, regionsOf } from "../src/geo.ts";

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

test("Georgia is the US state after a US place or a city that isn't the country's", () => {
  const places: [string, string[]][] = [
    ["Atlanta, Georgia", ["US"]], ["Macon, Georgia", ["US"]], ["Macon, Georgia, United States", ["US"]], ["Remote - Georgia, US", ["US"]],
    ["Texas; Georgia", ["US"]], ["Tbilisi, Georgia", ["GE"]], ["New York; Tbilisi, Georgia", ["GE", "US"]],
    ["Georgia", ["GE"]], ["Remote, Georgia", ["GE"]], ["Remote, ., Georgia", ["GE"]], ["Germany; Georgia", ["DE", "GE"]],
  ];
  for (const [text, countries] of places) assert.deepEqual(parseLocation(text).countries, countries, text);
});

test("each city with its own country", () => {
  const cities: [string, string[]][] = [
    ["London; Austin, TX", ["GB london", "US austin"]], ["London, Ontario", ["CA london"]], ["London, UK", ["GB london"]],
    ["London, Paris", ["GB london", "FR paris"]], ["Paris, Texas", ["US paris"]], ["Vancouver, WA", ["US vancouver"]],
    ["Dublin, OH", ["US dublin"]], ["Dublin", ["IE dublin"]], ["München, Germany", ["DE munich"]], ["Munich", ["DE munich"]],
    ["Bangalore, India - Remote", ["IN bengaluru"]], ["Bengaluru", ["IN bengaluru"]], ["Göteborg, Sweden", ["SE gothenburg"]],
    ["New York City, NY", ["US new-york"]], ["Washington, D.C", ["US washington-d-c"]], ["Atlanta, Georgia", ["US atlanta"]],
    ["Hyderabad India", ["IN hyderabad"]],
    ["Athens, Georgia", ["US athens"]], ["Bengaluru, IN", ["IN bengaluru"]], ["Berlin, DE", ["DE berlin"]], ["Indianapolis, IN", ["US indianapolis"]],
    ["København, Denmark", ["DK copenhagen"]], ["Wrocław, Poland", ["PL wroclaw"]], ["East Coast, United States", []], ["Birmingham", []], ["Remote - US", []], ["Germany", []], ["Singapore", []],
  ];
  for (const [text, want] of cities) assert.deepEqual(placesOf(text).map((c) => `${c.country} ${c.slug}`), want, text);
});

test("every country people work in is in one continent", () => {
  assert.deepEqual(["US", "MX", "BR", "GB", "IN", "AE", "EG", "TR", "AU", "PA"].map(continentOf),
    ["north-america", "north-america", "south-america", "europe", "asia", "asia", "africa", "asia", "oceania", "north-america"]);
  // Islands where nobody lives or works.
  assert.deepEqual(COUNTRIES.map((c) => c.code).filter((code) => !continentOf(code)).sort(), ["BV", "GS", "HM", "IO", "TF", "UM"]);
});
