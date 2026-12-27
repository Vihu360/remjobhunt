/** Ways a title says "work from home". Not a shop's name ("Work at Home Depot"), or how many days of it ("2 days WFH"). */
const PHRASE = /(?:\b(?:permanent|permanently|100%|fully?)\s+)?\b(?:work(?:ing)?[\s-]*(?:from|at)[\s-]*home|wfh)\b(?!\s+(?:depot|instead|goods|\d+\s*days?))!*(?:[\s-]based\b(?!\s+in\b))?(?:\s+opportunity(?=\s*[:–-]))?(?:\s+as\s+(?:an?\s+)?)?/gi;
const DAYS = /\bdays?\s+(?:a\s+week\s+)?(?:work(?:ing)?[\s-]*(?:from|at)[\s-]*home|wfh)\b/i;

/** "Remote" and the words that go with it, as "Fully Remote" or "Remote position". */
const REMOTE = /(?<![\p{L}\p{N}]|[\p{L}\p{N}]-)(?:(?:100\s?%|full(?!-)|fully|completely|permanently)\s+)?remote(?:\s+(?:job|role|position|opportunity|only|in(?:\s+the)?(?=\s+\p{L})))?(?![\p{L}\p{N}]|-[\p{L}\p{N}])/giu;
/** The job is something else too, or may be. */
const NOT_ONLY_REMOTE = /\bhybrid|\bon-?\s?site\b|\bin[- ](?:office|person)\b|\b(?:non|not|semi|partially|partly)[- ]remote\b|\bremote[- ](?:eligible|optional|possible|friendly)/i;
/** Words "remote" belongs to: "Remote Support Engineer", "Remote Sensing Scientist". */
const REMOTE_WORK = /^\s+(?:sens|support|servic|monitor|patient|access|control|pilot|online|area|site|operat|desktop|hands|diagnos|team|work|vehicle|driv|video|visual|assess|infrastructure|management|learning|care\b|device|deposition|proctor|identity|patholog|ident|connect|system|or\b|and\b|with\b|from\b|for\b|to\b|first\b|within\b|at\b|on\b)/i;

/** Marks each "remote" that only says where the job is done: alone between dividers, at the end, or before the job's name or a place. */
function markRemote(title: string) {
  if (NOT_ONLY_REMOTE.test(title)) return title;
  return title.replace(REMOTE, (found, offset: number) => {
    const before = title.slice(0, offset);
    const after = title.slice(offset + found.length);
    const ends = /^\s*(?:$|[()\]|,:;•/!–—\u0001]|-)/.test(after) && !/\b(?:or|and|of|for|the|not|into)\s+$/i.test(before);
    const leads = /(?:^|[(\[|–—:]|-|\b(?:full|part)[- ]time\s|^flexible\s)\s*$/i.test(before) && /^\s+[\p{L}\p{N}]/u.test(after) && !REMOTE_WORK.test(after);
    return ends || leads ? GONE : found;
  });
}

/** Too little to be a job's name by itself: "Work From Home Opportunity". */
const NOT_A_ROLE = /^(?:(?:remote|online|flexible|part|full|time|new|jobs?|roles?|positions?|opportunit(?:y|ies)|openings?|careers?|available|now|hiring|and|the|an?)\b\W*)*$/i;

const GONE = "\u0001";
const EDGE = "[\\s\\-–—|/,:;_•·]*";
const START = new RegExp(`^${EDGE}(?:${GONE}${EDGE})+`);
const END = new RegExp(`(?:${EDGE}${GONE})+${EDGE}$`);
const OPENING = new RegExp(`([(\\[])${EDGE}(?:${GONE}${EDGE})+`, "g");
const CLOSING = new RegExp(`(?:${EDGE}${GONE})+${EDGE}(?=[)\\]])`, "g");
const BRACKET = new RegExp(`(?:${EDGE}${GONE})+\\s*(?=\\()`, "g");
const MIDDLE = new RegExp(`(${EDGE})(?:${GONE}(${EDGE}))+`, "g");

/**
 * A remote job's title without "Remote" or "Work From Home": the site already says it's remote, and a list where most
 * titles start with the same words hides the job itself. "Fully Remote - Benefits Specialist" → "Benefits Specialist".
 * The title stays as it was when little else is in it.
 */
export function withoutRemote(title: string) {
  if (DAYS.test(title)) return title;
  const marked = markRemote(title.replace(PHRASE, (found) => GONE + (/\s$/.test(found) ? " " : "")));
  if (marked === title) return title;
  const clean = marked
    .replace(OPENING, "$1")
    .replace(CLOSING, "")
    .replace(/\s*(?:\(\s*\)|\[\s*\])/g, "")
    .replace(START, "")
    .replace(END, "")
    // "Engineer - Remote (Spain)": the brackets need no divider.
    .replace(BRACKET, " ")
    // What divided it from the words on either side: one of the two is enough.
    .replace(MIDDLE, (_, left: string, right: string) => (left.trim() ? left : right.trim() ? right : " "))
    .replace(/\s+/g, " ")
    .trim();
  return NOT_A_ROLE.test(clean) ? title : clean[0].toUpperCase() + clean.slice(1);
}
