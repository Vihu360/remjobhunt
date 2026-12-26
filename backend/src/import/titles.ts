/** Ways a title says "work from home". Not a shop's name ("Work at Home Depot"), or how many days of it ("2 days WFH"). */
const PHRASE = /(?:\b(?:permanent|permanently|100%|fully?)\s+)?\b(?:work(?:ing)?[\s-]*(?:from|at)[\s-]*home|wfh)\b(?!\s+(?:depot|instead|goods|\d+\s*days?))!*(?:[\s-]based\b(?!\s+in\b))?(?:\s+opportunity(?=\s*[:–-]))?(?:\s+as\s+(?:an?\s+)?)?/gi;
const DAYS = /\bdays?\s+(?:a\s+week\s+)?(?:work(?:ing)?[\s-]*(?:from|at)[\s-]*home|wfh)\b/i;

/** Too little to be a job's name by itself: "Work From Home Opportunity". */
const NOT_A_ROLE = /^(?:(?:remote|online|flexible|part|full|time|new|jobs?|roles?|positions?|opportunit(?:y|ies)|openings?|careers?|available|now|hiring|and|the|an?)\b\W*)*$/i;

const GONE = "\u0001";
const EDGE = "[\\s\\-–—|/,:;_•·]*";
const START = new RegExp(`^${EDGE}(?:${GONE}${EDGE})+`);
const END = new RegExp(`(?:${EDGE}${GONE})+${EDGE}$`);
const OPENING = new RegExp(`([(\\[])${EDGE}(?:${GONE}${EDGE})+`, "g");
const CLOSING = new RegExp(`(?:${EDGE}${GONE})+${EDGE}(?=[)\\]])`, "g");
const MIDDLE = new RegExp(`(${EDGE})(?:${GONE}(${EDGE}))+`, "g");

/**
 * A remote job's title without "Work From Home": the site already says it's remote, and a list where most titles
 * start with the same words hides the job itself. "Work From Home - Benefits Specialist" → "Benefits Specialist".
 * The title stays as it was when little else is in it.
 */
export function withoutWorkFromHome(title: string) {
  if (DAYS.test(title)) return title;
  const marked = title.replace(PHRASE, (found) => GONE + (/\s$/.test(found) ? " " : ""));
  if (marked === title) return title;
  const clean = marked
    .replace(OPENING, "$1")
    .replace(CLOSING, "")
    .replace(/\s*(?:\(\s*\)|\[\s*\])/g, "")
    .replace(START, "")
    .replace(END, "")
    // What divided it from the words on either side: one of the two is enough.
    .replace(MIDDLE, (_, left: string, right: string) => (left.trim() ? left : right.trim() ? right : " "))
    .replace(/\s+/g, " ")
    .trim();
  return NOT_A_ROLE.test(clean) ? title : clean[0].toUpperCase() + clean.slice(1);
}
