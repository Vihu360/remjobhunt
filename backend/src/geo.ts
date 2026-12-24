/**
 * Reads where a job can be done from the company's own words ("Remote - US", "EMEA",
 * "Berlin; London", "Anywhere") into ISO country codes and region codes.
 */

export const REGIONS = {
  europe: "Europe",
  emea: "Europe, Middle East and Africa",
  "north-america": "North America",
  "latin-america": "Latin America",
  americas: "The Americas",
  apac: "Asia-Pacific",
  asia: "Asia",
  "middle-east": "Middle East",
  africa: "Africa",
  oceania: "Oceania",
} as const;

export type Region = keyof typeof REGIONS;

const list = (codes: string) => codes.split(" ");

const EUROPE = list("AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK");
const MIDDLE_EAST = list("AE BH IL IQ IR JO KW LB OM PS QA SA SY TR YE EG");
const AFRICA = list("AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW");
const NORTH_AMERICA = list("US CA MX");
const LATIN_AMERICA = list("MX GT BZ HN SV NI CR PA CU DO HT JM TT BS BB PR AR BO BR CL CO EC GY PE PY SR UY VE");
const ASIA = list("AF AM AZ BD BN BT CN GE HK ID IN JP KG KH KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TJ TL TM TW UZ VN");
const OCEANIA = list("AU NZ FJ PG WS TO VU SB KI FM MH NR PW TV");

const MEMBERS: Record<Region, string[]> = {
  europe: EUROPE,
  emea: [...EUROPE, ...MIDDLE_EAST, ...AFRICA],
  "north-america": NORTH_AMERICA,
  "latin-america": LATIN_AMERICA,
  americas: [...NORTH_AMERICA, ...LATIN_AMERICA],
  apac: [...ASIA, ...OCEANIA],
  asia: ASIA,
  "middle-east": MIDDLE_EAST,
  africa: AFRICA,
  oceania: OCEANIA,
};

/** The regions a country belongs to, so "EMEA" jobs show up for someone in Germany. */
export function regionsOf(code: string): Region[] {
  return (Object.keys(MEMBERS) as Region[]).filter((region) => MEMBERS[region].includes(code));
}

export const CONTINENTS = { europe: "Europe", asia: "Asia", africa: "Africa", "north-america": "North America", "south-america": "South America", oceania: "Oceania" } as const;
export type Continent = keyof typeof CONTINENTS;

const SOUTH_AMERICA = list("AR BO BR CL CO EC FK GF GY PE PY SR UY VE");
/** The one continent a country is counted in: the Middle East in Asia, Central America and the Caribbean in North America. */
export function continentOf(code: string): Continent | null {
  const within = (countries: string[], others: string) => countries.includes(code) || others.split(" ").includes(code);
  if (within(EUROPE, "AX SJ")) return "europe";
  if (within(AFRICA, "EH RE SH YT")) return "africa";
  if (within([...ASIA, ...MIDDLE_EAST], "KP CC CX")) return "asia";
  if (within(OCEANIA, "AS CK GU MP NC NF NU PF PN TK WF")) return "oceania";
  if (SOUTH_AMERICA.includes(code)) return "south-america";
  return within([...NORTH_AMERICA, ...LATIN_AMERICA], "AG AI AW BL BM BQ CW DM GD GL GP KN KY LC MF MQ MS PM SX TC VC VG VI") ? "north-america" : null;
}

const names = new Intl.DisplayNames(["en"], { type: "region" });
// Codes the runtime names that are not ISO 3166 countries, or duplicate one (FX is France, UK is GB).
// Codes the browser names that aren't current countries: reserved codes, and withdrawn ones
// it maps to today's names (DD East Germany → "Germany", YU Yugoslavia → "Serbia", DY Dahomey → "Benin").
const NOT_ISO = list("AC AQ CP CQ DG EA EU EZ FX IC QO SU TA UK UN XA XB ZZ AN BU CS DD DY HV NH RH TP VD YD YU ZR");

/** Every ISO 3166 country the runtime knows, by name. */
export const COUNTRIES: { code: string; name: string }[] = (() => {
  const out: { code: string; name: string }[] = [];
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const name = names.of(code);
      // Unknown codes come back unchanged; EU, UN and similar are not countries.
      if (name && name !== code && !NOT_ISO.includes(code)) out.push({ code, name });
    }
  }
  return out.sort((x, y) => x.name.localeCompare(y.name));
})();

const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

const ALIASES: Record<string, string> = {
  usa: "US", "u s": "US", "u s a": "US", "united states of america": "US", america: "US", "us based": "US",
  uk: "GB", "u k": "GB", britain: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB", "northern ireland": "GB",
  uae: "AE", emirates: "AE", "south korea": "KR", korea: "KR", czechia: "CZ", "czech republic": "CZ", holland: "NL",
  "the netherlands": "NL", turkiye: "TR", "türkiye": "TR", russia: "RU", vietnam: "VN", "viet nam": "VN", taiwan: "TW",
  "hong kong": "HK", macau: "MO", "ivory coast": "CI", "cote d ivoire": "CI", "dr congo": "CD", "bosnia": "BA",
  "north macedonia": "MK", macedonia: "MK", moldova: "MD", "the philippines": "PH", "the bahamas": "BS", laos: "LA",
  iran: "IR", syria: "SY", "palestine": "PS", tanzania: "TZ", bolivia: "BO", venezuela: "VE", brasil: "BR",
  deutschland: "DE", "españa": "ES", espana: "ES", "méxico": "MX", ksa: "SA", "saudi": "SA", "washington d c": "US",
  houston: "US", "bay area": "US", "silicon valley": "US",
};

const US_STATES = list("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC");
// "Georgia" and "Washington" are left out: they are also a country and a city name.
const US_STATE_NAMES = [
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware", "florida", "hawaii",
  "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts",
  "michigan", "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire", "new jersey",
  "new mexico", "new york", "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island",
  "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "west virginia", "wisconsin", "wyoming",
];
const CA_PROVINCES = list("ON QC BC AB MB SK NS NB NL PE YT NT NU");
const CA_PROVINCE_NAMES = ["ontario", "quebec", "british columbia", "alberta", "manitoba", "saskatchewan", "nova scotia", "new brunswick", "newfoundland"];

// Cities that appear in job locations without their country.
const CITIES: Record<string, string> = {
  "san francisco": "US", "new york city": "US", nyc: "US", seattle: "US", austin: "US", boston: "US", chicago: "US", denver: "US",
  "los angeles": "US", atlanta: "US", miami: "US", dallas: "US", "washington dc": "US", "palo alto": "US", "mountain view": "US",
  "san jose": "US", "san diego": "US", portland: "US", toronto: "CA", vancouver: "CA", montreal: "CA", ottawa: "CA", calgary: "CA",
  london: "GB", manchester: "GB", edinburgh: "GB", dublin: "IE", berlin: "DE", munich: "DE", hamburg: "DE", paris: "FR",
  amsterdam: "NL", madrid: "ES", barcelona: "ES", lisbon: "PT", porto: "PT", stockholm: "SE", copenhagen: "DK", oslo: "NO",
  helsinki: "FI", warsaw: "PL", krakow: "PL", prague: "CZ", vienna: "AT", zurich: "CH", geneva: "CH", milan: "IT", rome: "IT",
  athens: "GR", bucharest: "RO", budapest: "HU", tallinn: "EE", riga: "LV", vilnius: "LT", kyiv: "UA", belgrade: "RS",
  "tel aviv": "IL", dubai: "AE", "abu dhabi": "AE", riyadh: "SA", istanbul: "TR", cairo: "EG", lagos: "NG", nairobi: "KE",
  "cape town": "ZA", johannesburg: "ZA", bangalore: "IN", bengaluru: "IN", mumbai: "IN", delhi: "IN", "new delhi": "IN",
  hyderabad: "IN", pune: "IN", chennai: "IN", gurgaon: "IN", gurugram: "IN", noida: "IN", singapore: "SG", tokyo: "JP", seoul: "KR",
  shanghai: "CN", beijing: "CN", shenzhen: "CN", manila: "PH", jakarta: "ID", "kuala lumpur": "MY", bangkok: "TH",
  "ho chi minh city": "VN", sydney: "AU", melbourne: "AU", brisbane: "AU", auckland: "NZ", "sao paulo": "BR", "são paulo": "BR",
  "mexico city": "MX", "buenos aires": "AR", bogota: "CO", "bogotá": "CO", santiago: "CL", lima: "PE", medellin: "CO",
};

const REGION_WORDS: [RegExp, Region][] = [
  [/\bemea\b/, "emea"],
  [/\b(europe|european union|eu|eea|cet|cest)\b/, "europe"],
  [/\b(north america|n america|na|namer|noram)\b/, "north-america"],
  [/\b(latam|latin america|south america|central america|caribbean)\b/, "latin-america"],
  [/\b(americas|amer|amers)\b/, "americas"],
  [/\b(apac|asia pacific|asia-pacific|apj)\b/, "apac"],
  [/\b(asia|southeast asia|sea)\b/, "asia"],
  [/\b(middle east|mena|gcc)\b/, "middle-east"],
  [/\b(africa|sub saharan africa)\b/, "africa"],
  [/\b(oceania|anz)\b/, "oceania"],
];

// Two capital letters that are usually words or regions in a location, not a country code.
const NOT_COUNTRY_CODES = list("IN OR ME NA AI PM HR QA IT PR SA");

const WORLDWIDE = /\b(anywhere|worldwide|global|globally|international|all locations|any location|all countries|world)\b/;
const SURELY_WORLDWIDE = /\b(worldwide|anywhere in the world|globally|work from anywhere)\b/;
const REMOTE_ONLY = /^\s*(100%?\s*|fully\s*)?(remote|remoto|distributed)(\s+(first|friendly|only|ok|job|position))?(\s+(remote|remoto))*\s*$/;

// Parts of the US named without the country.
const US_PLACES = /\b(east coast|west coast|midwest|pacific time( zone)?|eastern time( zone)?|central time( zone)?|mountain time( zone)?|district of columbia|washington dc|washington|nationwide us)\b/;

const nameToCode = new Map<string, string>([
  ...COUNTRIES.map((c): [string, string] => [norm(c.name), c.code]),
  ...Object.entries(ALIASES).map(([alias, code]): [string, string] => [norm(alias), code]),
]);

function norm(text: string) {
  return ` ${text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

// Georgia the country, by its cities. "Atlanta, Georgia" and "Macon, Georgia" are in the US state.
const IN_GEORGIA = /\b(tbilisi|batumi|kutaisi|rustavi|poti|zugdidi|gori)\b/i;
const CITY_THEN_GEORGIA = /\p{L}{3,}[^,;/|]*,\s*georgia\b/iu;
const NO_CITY_BEFORE = /\b(remote|hybrid|on-?site|anywhere|worldwide)\s*,\s*georgia\b/i;

export interface Place {
  /** No country or region limit. */
  anywhere: boolean;
  countries: string[];
  regions: Region[];
}

/** Reads a location like "Remote - US; Toronto, ON" or "EMEA" into countries and regions. */
export function parseLocation(text: string): Place {
  const countries = new Set<string>();
  const regions = new Set<Region>();
  const ambiguous = new Set<string>();
  let georgia = false;

  for (const part of text.split(/[;/|•]|\bor\b|\band\b|\n/i)) {
    const words = norm(part);
    if (!words.trim()) continue;

    // US states named after other places would otherwise read as those countries.
    const forCountries = words.replace(/ new (mexico|jersey) /g, " ");
    for (const [name, code] of nameToCode) if (forCountries.includes(name)) {
      if (code === "GE") georgia = true;
      else countries.add(code);
    }
    for (const [city, code] of Object.entries(CITIES)) if (words.includes(norm(city))) countries.add(code);
    for (const [pattern, region] of REGION_WORDS) if (pattern.test(words)) regions.add(region);

    // "Austin, TX", "Remote - US", "US-Remote": two capital letters as their own word.
    for (const [, token] of part.matchAll(/(?:^|[\s,(\-–])([A-Z]{2})(?=$|[\s,):\-–])/g)) {
      const afterComma = new RegExp(`,\\s*${token}\\b`).test(part);
      if (token === "US" || (US_STATES.includes(token) && (!COUNTRY_CODES.has(token) || afterComma))) countries.add("US");
      else if (CA_PROVINCES.includes(token) && afterComma) countries.add("CA");
      // Both a state and a country (VA, CO, PA, DE…): decided once the whole location is read.
      else if (US_STATES.includes(token)) ambiguous.add(token);
      else if (COUNTRY_CODES.has(token) && !NOT_COUNTRY_CODES.includes(token)) countries.add(token);
    }
    if (US_STATE_NAMES.some((state) => words.includes(` ${state} `)) || US_PLACES.test(words)) countries.add("US");
    if (CA_PROVINCE_NAMES.some((province) => words.includes(` ${province} `))) countries.add("CA");
  }

  // The state next to US places or after a city that isn't the country's; on its own it is read as the country.
  if (georgia && (IN_GEORGIA.test(text) || !countries.has("US"))) {
    countries.add(!IN_GEORGIA.test(text) && CITY_THEN_GEORGIA.test(text) && !NO_CITY_BEFORE.test(text) ? "US" : "GE");
  }

  // Next to other US places, "VA" is Virginia. On its own it is read as the country.
  if (ambiguous.size && !countries.has("US")) for (const code of ambiguous) if (!NOT_COUNTRY_CODES.includes(code)) countries.add(code);
  if (ambiguous.size && countries.has("US")) countries.add("US");

  const normalized = norm(text);
  // "Anywhere in the US" and "US: All locations" are limited to the US; "Worldwide" is not, even next to a country.
  const placeNamed = countries.size > 0 || regions.size > 0;
  const anywhere = SURELY_WORLDWIDE.test(normalized) || (!placeNamed && (WORLDWIDE.test(normalized) || REMOTE_ONLY.test(normalized.trim())));
  return { anywhere, countries: [...countries].sort(), regions: [...regions].sort() };
}

// Words around a place that aren't part of its name: "Hybrid", "Denver Office", "Greater London".
const AROUND_PLACES = /\b(100%|fully|remote|remoto|hybrid|on-?\s?site|in-?\s?office|in-?\s?person|offices?|hq|headquarters|head office|home ?based|home|work from|wfh|flexible|based|campus|greater|metro(politan)?( area)?|downtown|central|only|preferred|city of)\b/gi;
// Parts that name something other than a city.
const NOT_CITY = /\b(county|area|region|regional|state|province|territory|time ?zones?|coast|midwest|northeast|southeast|southwest|northwest|north|south|east|west|nationwide|national|countries|country|locations?|multiple|various|several|any|anywhere|all|field|travel|site|plant|airport|facility|warehouse|store|clinic|hospital|school|center|centre|building|floor|suite|street|road|avenue|blvd|drive|team|us|usa|uk|eu|bay|and|with|within|near|the|of|to|in|for|job|role|position|tbd|other|virtual|hub|statewide|half|times|hotel|southern|northern|eastern|western)\b/i;
const NEVER_CITY = /[&#…]|\b(and|anywhere|global|international|distributed|unites|solutions|inc|hubs?|territory|time ?zones?|bay area|prefecture|darul)\b/i;
/** States and provinces outside the US and Canada that job locations name. */
const OTHER_STATES = new Set(("maharashtra karnataka telangana gujarat haryana kerala punjab rajasthan leinster munster connacht bayern bavaria hessen hesse " +
  "nsw queensland catalonia lombardia ile-de-france noord-holland zuid-holland cambridgeshire hampshire surrey kent essex berkshire hertfordshire").split(" ")
  .concat("tamil nadu", "uttar pradesh", "madhya pradesh", "andhra pradesh", "west bengal", "new south wales", "western australia", "south australia",
    "ile de france", "noord holland", "zuid holland", "baden wurttemberg", "north rhine westphalia", "nordrhein westfalen", "johor darul takzim"));
// Real cities that the rule above would drop.
const CITY_ANYWAY = /^(north|south|east|west|the|bay) [a-z]|\b(city|beach|park|bay|field|hills?)$|^salt lake/i;
const CITY_NAMES: Record<string, string> = {
  nyc: "New York", "new york city": "New York", sf: "San Francisco", "sf bay": "San Francisco", "san fran": "San Francisco",
  houston: "Houston", "washington dc": "Washington, D.C.", "washington d c": "Washington, D.C.",
};

const isPlaceName = (words: string) =>
  nameToCode.has(words) || US_STATE_NAMES.includes(words.trim()) || CA_PROVINCE_NAMES.includes(words.trim()) ||
  REGION_WORDS.some(([pattern]) => pattern.test(words)) || /^ (quebec|newfoundland and labrador|district of columbia|georgia|washington) $/.test(words) || OTHER_STATES.has(words.trim());

/** "Hyderabad India" and "Ontario-Toronto" without the country or state. A piece that is only one is left whole. */
function withoutCountry(piece: string) {
  const [, before, , after] = /^\s*(.+?)([\s-])(\p{Lu}\S+)\s*$/u.exec(piece) ?? [];
  if (!before || !after || norm(piece).trim() in CITIES || isPlaceName(norm(piece)) || /^new$/i.test(before)) return piece;
  if (isPlaceName(norm(after)) && !/^(mexico|georgia|washington|city)$/i.test(after)) return before;
  return piece.includes("-") && isPlaceName(norm(before)) ? after : piece;
}

/**
 * The cities a location names: "Remote - US; Toronto, ON" gives Toronto, "California, United States" none.
 * Only names that are surely cities, or stand where one does: the first part of "Costa Mesa, California, United States".
 */
export function citiesOf(text: string): string[] {
  const cities = new Map<string, string>();
  const add = (written: string) => {
    const shouted = written === written.toUpperCase() || written === written.toLowerCase();
    const name = shouted ? written.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : written;
    const words = norm(name).trim();
    const known = CITY_NAMES[words] ?? (words === "new york" ? "New York" : name);
    cities.set(norm(known), known);
  };

  for (const part of text.replace(/\bD\.?C\.?(?=$|[\s,;/|)])/g, "DC").split(/[;/|•·\n]|\s+or\s+/i)) {
    // "US-CA-Menlo Park" is written country, state, city.
    const pieces = part.replace(/^\s*[A-Z]{2,3}-(?:[A-Z]{2}-)?(?=[A-Z])/, "").split(/[,()]|\s[-–—]\s|:\s/)
      .map(withoutCountry)
      .map((piece) => piece.replace(AROUND_PLACES, " ")
        // "Dublin 24", "Palo Alto CA 94304", "Beijing-MSO", "Hong Kong SAR".
        .replace(/(\s+\d+)+\s*$/, "").replace(/(?<=\p{L}{3,})(\s+(SAR|[A-Z]{2})|-[A-Z]{2,3})\s*$/u, "").replace(/^[\s.\-–]+|[\s.\-–]+$/g, "").replace(/\s+/g, " "));
    let found = false;
    pieces.forEach((piece, i) => {
      const words = norm(piece);
      const name = words.trim();
      if (!name) return;
      const next = norm(pieces[i + 1] ?? "").trim();
      if (name === "washington" && /^(dc|district of columbia)$/.test(next)) { add("Washington DC"); found = true; return; }
      // "New York" is the city where one belongs, and the state after another city or before the country.
      if (name === "new york" && !found && !(/\bremote\b/i.test(text) && next !== "ny" && next !== "new york")) { add(piece); found = true; return; }
      if (name in CITIES || name in CITY_NAMES) { if (name === "houston" || !nameToCode.has(words)) add(piece); found = true; return; }
      if (found || isPlaceName(words)) return;
      if (/\d/.test(piece) || !/^\p{Lu}/u.test(piece) || piece.length < 3 || piece.length > 32 || name.split(" ").length > 4) return;
      if (/^[A-Z]{2,4}$/.test(piece) || NEVER_CITY.test(piece) || (NOT_CITY.test(piece) && !CITY_ANYWAY.test(piece))) return;
      add(piece);
      found = true;
    });
  }
  return [...cities.values()];
}

/** Other spellings of a city, to the one it's listed under. */
const SAME_CITY: Record<string, string> = {
  munchen: "Munich", muenchen: "Munich", koln: "Cologne", koeln: "Cologne", nurnberg: "Nuremberg", nuernberg: "Nuremberg", hannover: "Hanover",
  duesseldorf: "Düsseldorf", "frankfurt am main": "Frankfurt", goteborg: "Gothenburg", kobenhavn: "Copenhagen", wien: "Vienna", zuerich: "Zürich",
  geneve: "Geneva", milano: "Milan", roma: "Rome", firenze: "Florence", torino: "Turin", napoli: "Naples", venezia: "Venice", lisboa: "Lisbon",
  sevilla: "Seville", warszawa: "Warsaw", cracow: "Krakow", praha: "Prague", bruxelles: "Brussels", brussel: "Brussels", antwerpen: "Antwerp",
  gent: "Ghent", "den haag": "The Hague", bucuresti: "Bucharest", beograd: "Belgrade", kiev: "Kyiv", bangalore: "Bengaluru", gurgaon: "Gurugram",
  "new delhi": "Delhi", bombay: "Mumbai", "ciudad de mexico": "Mexico City", cdmx: "Mexico City", "ho chi minh": "Ho Chi Minh City", hcmc: "Ho Chi Minh City",
  "ciudad de": "Mexico City", "tel aviv yafo": "Tel Aviv", "pune city": "Pune", "mt pleasant": "Mount Pleasant", "saint petersburg": "St. Petersburg",
  "saint louis": "St. Louis", "st louis": "St. Louis", "saint paul": "St. Paul", "st paul": "St. Paul",
};

/** Stand where a city would, but aren't one. */
const NO_CITY = /^((east|west) coast|nederland)$/;

// Letters that don't come apart into a plain one and its accent.
const PLAIN: Record<string, string> = { ø: "o", ł: "l", đ: "d", ß: "ss", æ: "ae", œ: "oe", ı: "i" };
const plain = (text: string) => norm(text.toLowerCase().replace(/[øłđßæœı]/g, (c) => PLAIN[c])).trim();
export const slugOf = (name: string) => plain(name).replace(/ /g, "-");

export interface CityPlace {
  country: string;
  slug: string;
  name: string;
}

/**
 * The cities a location names, each with its country: "London; Austin, TX" gives London in GB and Austin in the US.
 * A city whose country can't be told ("Birmingham") is left out.
 */
export function placesOf(text: string): CityPlace[] {
  const places = new Map<string, CityPlace>();
  let whole: string[] | undefined;
  for (const part of text.replace(/\bD\.?C\.?(?=$|[\s,;/|)])/g, "DC").split(/[;/|•·\n]|\s+or\s+/i)) {
    for (const city of citiesOf(part)) {
      const words = norm(city).trim();
      // Where the part names two countries, what stands beside the city says which: "London, Ontario" is in Canada. Other cities there say nothing.
      const beside = part.split(",").filter((piece) => !norm(piece).includes(` ${words} `) && !(norm(piece).trim() in CITIES));
      const near = parseLocation(`, ${beside.join(", ")}`).countries.map((code) => (code === "GE" && !IN_GEORGIA.test(part) ? "US" : code));
      const inPart = parseLocation(part).countries;
      const known = Object.hasOwn(CITIES, words) ? CITIES[words] : null;
      // "Bengaluru, IN" and "Berlin, DE" are in India and Germany, not Indiana and Delaware.
      const itsCode = known && beside.some((piece) => piece.trim() === known);
      const country = (inPart.length === 1 ? inPart[0] : itsCode ? known : near.length === 1 ? near[0] : known) ?? ((whole ??= parseLocation(text).countries).length === 1 ? whole[0] : null);
      if (!country || NO_CITY.test(words)) continue;
      const name = SAME_CITY[plain(city)] ?? city;
      const slug = slugOf(name);
      places.set(`${country} ${slug}`, { country, slug, name });
    }
  }
  return [...places.values()];
}
