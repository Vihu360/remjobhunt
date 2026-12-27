import { REMOTE_COMPANIES } from "./remote-companies.ts";

export type Ats =
  | "greenhouse" | "ashby" | "lever" | "bamboohr" | "workday" | "workable" | "smartrecruiters" | "personio" | "recruitee" | "breezy" | "rippling" | "gem"
  | "teamtailor" | "pinpoint" | "oracle" | "keka" | "zoho" | "hibob" | "jazzhr" | "paylocity"
  | "ycombinator"
  /** Not a hiring system: a company that lists its jobs only on its own website. See own-site.ts. */
  | "website";

export type Only = "IN" | "remote";

export interface Board {
  name: string;
  ats: Ats;
  /** The company's board name in its hiring system, as in boards.greenhouse.io/<token>. */
  token: string;
  /** Read only this country's jobs, or only remote and hybrid ones: for large employers whose other jobs would swamp the site. */
  only?: Only;
  /** For a company whose name another one has already: its website, which tells them apart (namesakes.ts). */
  website?: string;
}

// Companies whose public job boards had remote jobs when checked on 2026-12-18.
// To add one, find its careers page: links on boards.greenhouse.io/<token>,
// jobs.ashbyhq.com/<token> or jobs.lever.co/<token> give the system and token.
// Boards that stop answering are reported by `npm run import` and keep their last jobs.
const g = (name: string, token: string): Board => ({ name, ats: "greenhouse", token });
const a = (name: string, token: string): Board => ({ name, ats: "ashby", token });
const l = (name: string, token: string): Board => ({ name, ats: "lever", token });
const b = (name: string, token: string): Board => ({ name, ats: "bamboohr", token });

/** Companies that list their jobs only on their own website: the token is their careers page's address, without https://. */
const w = (name: string, token: string): Board => ({ name, ats: "website", token });

/** Large employers hiring in India, read for their jobs there only. Each board was checked on 2026-12-19. */
const IN = (ats: Ats, boards: Record<string, string>): Board[] => Object.entries(boards).map(([name, token]) => ({ name, ats, token, only: "IN" }));
const INDIA: Board[] = [
  ...IN("oracle", {
    "JPMorganChase": "jpmc.fa/CX_1001", "American Express": "egug.fa.us2/CX_1", "Honeywell": "ibqbjb.fa.ocs/Honeywell", "Nokia": "fa-evmr-saasfaprod1.fa.ocs/CX_1",
    "Emerson": "hdjq.fa.us2/CX_1", "Oracle": "eeho.fa.us2/CX_45001", "Akamai": "fa-extu-saasfaprod1.fa.ocs/CX_1", "Texas Instruments": "edbz.fa.us2/CX",
    "Marriott International": "ejwl.fa.us2/MI_CS_1", "BNY": "eofe.fa.us2/CX_1001",
  }),
  ...IN("smartrecruiters", {
    "Bosch": "boschgroup", "Experian": "experian", "WNS": "wnsglobalservices144", "AbbVie": "abbvie", "Western Digital": "westerndigital", "NielsenIQ": "nielseniq",
    "Sutherland": "sutherland", "Wise": "wise", "Ubisoft": "ubisoft2", "Avery Dennison": "averydennison", "Endava": "endava", "Eurofins": "eurofins",
    "Continental": "continental", "SGS": "sgs", "Grab": "grab", "Version 1": "version1", "Accor": "accorhotel",
  }),
  ...IN("workday", {
    "Accenture": "accenture.wd103/AccentureCareers", "Cisco": "cisco.wd5/Cisco_Careers", "NVIDIA": "nvidia.wd5/NVIDIAExternalCareerSite", "Abbott": "abbott.wd5/abbottcareers",
    "Philips": "philips.wd3/jobs-and-careers", "HP": "hp.wd5/ExternalCareerSite", "Mastercard": "mastercard.wd1/CorporateCareers",
    "Unilever": "unilever.wd3/Unilever_Experienced_Professionals", "Diageo": "diageo.wd3/Diageo_Careers",
  }),
];

/**
 * Startups and scaleups on Workday, found on Failory on 2026-12-26 through their own websites. Named here
 * because a Workday board often gives only its own short name, like "recar" for Slate Auto.
 */
const WORKDAY: Record<string, string> = {
  ApplyBoard: "applyboard.wd3/ApplyBoardNH", "Arctic Wolf": "arcticwolf.wd1/External", AutoStore: "autostore.wd3/autostore",
  Availity: "availity.wd1/Availity_Careers_India", Avant: "avant.wd503/External_Careers", "Axiom Space": "axiomspace.wd5/External_Career_Site",
  BetMGM: "betmgminc.wd5/BetMGM", "Boston Dynamics": "bostondynamics.wd1/Boston_Dynamics", BrowserStack: "browserstack.wd3/External",
  Carbon: "carbon.wd504/carboncareers", "Cityblock Health": "cityblockhealth.wd1/CityblockExternalCareerSite",
  "Devoted Health": "devoted.wd1/Devoted", FNZ: "fnz.wd3/fnz_careers", Genesys: "genesys.wd1/Genesys", Inari: "inari.wd108/Inari_Careers",
  Infobip: "infobip.wd3/InfobipCareers", insightsoftware: "magnitudesoftware.wd1/External",
  "Latitude Financial Services": "latitudefinancial.wd3/careers", Lytx: "lytx.wd1/Lytx", Marigold: "campaignmonitor.wd5/marigold",
  "Meow Wolf": "meowwolf.wd1/MeowWolf", ModMed: "modmed.wd501/ModMed12", Pax8: "pax8inc.wd12/Pax8Careers",
  Relativity: "kcura.wd1/External_Career_Site", ReliaQuest: "reliaquest.wd5/ReliaQuest_Careers", SiFive: "sifive.wd1/sifivecareers",
  "Slate Auto": "recar.wd108/SLATEcareers", Syniverse: "syniverse.wd1/SyniverseCareers", Tealium: "tealium.wd1/Careers",
  TeamSystem: "teamsystem.wd103/TeamSystem", "The Access Group": "theaccessgroup.wd103/Access_Group_External_Careers",
  Uniphore: "uniphore.wd503/Uniphore", "Wood Mackenzie": "woodmac.wd3/woodmaccareers", "WP Engine": "wpengine.wd1/WP_Engine",
  "X-energy": "xenergy.wd5/X-energyUS", Yanolja: "yanolja.wd102/External_Yanolja",
};

export const BOARDS: Board[] = [
  ...INDIA,
  ...Object.entries(WORKDAY).map(([name, token]): Board => ({ name, ats: "workday", token })),
  g("Airtable", "airtable"), g("Anthropic", "anthropic"), g("Bitwarden", "bitwarden"), g("Calendly", "calendly"),
  g("CircleCI", "circleci"), g("Cloudflare", "cloudflare"), g("Cockroach Labs", "cockroachlabs"), g("Coinbase", "coinbase"),
  g("Consensys", "consensys"), g("Databricks", "databricks"), g("Datadog", "datadog"), g("Discord", "discord"),
  g("Dropbox", "dropbox"), g("Duolingo", "duolingo"), g("Figure", "figure"), g("Fivetran", "fivetran"),
  g("GitLab", "gitlab"), g("Grafana Labs", "grafanalabs"), g("Gusto", "gusto"), g("Honeycomb", "honeycomb"),
  g("Intercom", "intercom"), g("JetBrains", "jetbrains"), g("LaunchDarkly", "launchdarkly"), g("Mercury", "mercury"),
  g("Mixpanel", "mixpanel"), g("Mozilla", "mozilla"), g("Netlify", "netlify"), g("Okta", "okta"),
  g("PagerDuty", "pagerduty"), g("PlanetScale", "planetscale"), g("Proton", "proton"), g("Reddit", "reddit"),
  g("Samsara", "samsara"), g("Stripe", "stripe"), g("Tailscale", "tailscale"), g("Twilio", "twilio"),
  g("Typeform", "typeform"), g("Vercel", "vercel"), g("Wikimedia Foundation", "wikimedia"),
  a("1Password", "1password"), a("Airbyte", "airbyte"), a("Alchemy", "alchemy"), a("Amplitude", "amplitude"),
  a("Anyscale", "anyscale"), a("Baseten", "baseten"), a("Buffer", "buffer"), a("Checkly", "checkly"),
  a("ClickHouse", "clickhouse"), a("Coder", "coder"), a("Cohere", "cohere"), a("DeepL", "deepl"),
  a("ElevenLabs", "elevenlabs"), a("FullStory", "fullstory"), a("Hightouch", "hightouch-inc"), a("InfluxData", "influxdata"),
  a("Kong", "kong"), a("Ledger", "ledger"), a("Linear", "linear"), a("Modal", "modal"),
  a("Notion", "notion"), a("OpenAI", "openai"), a("OpenSea", "opensea"), a("Perplexity", "perplexity"),
  a("Pinecone", "pinecone"), a("Plaid", "plaid"), a("PostHog", "posthog"), a("Railway", "railway"),
  a("Ramp", "ramp"), a("Render", "render"), a("Replit", "replit"), a("Sanity", "sanity"),
  a("Sentry", "sentry"), a("Snowflake", "snowflake"), a("Supabase", "supabase"), a("Synthesia", "synthesia"),
  a("Temporal", "temporal"), a("Vanta", "vanta"), a("Weaviate", "weaviate"), a("Webflow", "webflow"),
  a("Zapier", "zapier"),
  l("Binance", "binance"), l("Contentsquare", "contentsquare"), l("Fly.io", "fly"), l("JumpCloud", "jumpcloud"),
  l("Neon", "neon"), l("Nium", "nium"), l("Outreach", "outreach"), l("Ro", "ro"),
  l("Tala", "tala"), l("Toptal", "toptal"),

  // Companies known for hiring remotely across many countries, added 2026-12-18.
  g("Algolia", "algolia"), g("Asana", "asana"), g("Brave", "brave"), g("Canonical", "canonical"),
  g("CoreWeave", "coreweave"), g("DataCamp", "datacamp"), g("Descript", "descript"), g("Doximity", "doximity"),
  g("Fastly", "fastly"), g("Khan Academy", "khanacademy"), g("Neo4j", "neo4j"), g("Salesloft", "salesloft"),
  g("Sourcegraph", "sourcegraph91"), g("Stability AI", "stabilityai"), g("StackBlitz", "stackblitz"), g("Together AI", "togetherai"),
  g("Turing", "turing"), g("Upwork", "upwork"), g("Vonage", "vonage"), g("Yugabyte", "yugabyte"),
  a("Apollo.io", "apollo"), a("Astronomer", "astronomer"), a("Attio", "attio"), a("Circle", "circle"),
  a("Clerk", "clerk"), a("ClickUp", "clickup"), a("Close", "close"), a("Contra", "contra"),
  a("CUBE", "cube"), a("Deepgram", "deepgram"), a("Help Scout", "helpscout"), a("Hex", "hex"),
  a("Kit", "kit"), a("Lambda", "lambda"), a("lemlist", "lemlist"), a("Lightdash", "lightdash"),
  a("n8n", "n8n"), a("Oyster", "oyster"), a("Paddle", "paddle"), a("PandaDoc", "pandadoc"),
  a("Pleo", "pleo"), a("Prefect", "prefect"), a("Redis", "redis"), a("Resend", "resend"),
  a("RunPod", "runpod"), a("Speechmatics", "speechmatics"), a("Surfshark", "surfshark"), a("Thinkific", "thinkific"),
  l("Articulate", "articulate"), l("Brevo", "brevo"), l("Brilliant", "brilliant"), l("Kinsta", "kinsta"),
  l("Metabase", "metabase"), l("Zilliz", "zilliz"),
  b("Syskit", "syskit"),
  // Not the data centre company Verne Global, whose board we read as "VERNE": two companies with one name would become one.
  { name: "Verne (robotaxi)", ats: "teamtailor", token: "careers.letsverne.com" },
  { name: "KDC Projects", ats: "hibob", token: "kdcprojects" },
  w("Organica Water", "organicawater.com/owcareers/"),
  ...REMOTE_COMPANIES,
];
