/** Titles of internships, in the languages boards use. "Stage" alone is left to the type: "Stage Manager" is a job. */
const INTERN_TITLE = /(?<![\p{L}])(interns?|internships?|co-?op|stagiaires?|stage (?:pfe|de fin|[–—:-])|pflichtpraktikum|praktikum|praktikant(?:in)?|est[áa]gio|estagi[áa]ri[oa]|becari[oa]|pr[áa]cticas|tirocinio|stagista)(?![\p{L}])/iu;
/** Jobs about interns, not for them: "Internship Program Manager". */
const RUNS_INTERNS = /\b(?:intern|internship|co-?op)s?\s+(?:(?:and|&)\s+\w+\s+)?(?:programs?\s+)?(?:manager|coordinator|director|supervisor|recruiter|lead|specialist|advisor)\b|\b(?:manager|director|coordinator|recruiter|head)\b[ ,]+(?:of\s+)?(?:\w+\s+)?(?:internships?|interns|co-?op)\b/i;
const INTERN_TYPE = /(?<![\p{L}])(interns?|internships?|co-?op|stage|stagiaire|praktikum|praktikant|est[áa]gio)(?![\p{L}])/iu;

/** Whether a job is an internship, from its title and the type its board gives. */
export function isInternship(title: string, type: string | null) {
  if (type && INTERN_TYPE.test(type)) return true;
  return INTERN_TITLE.test(title) && !RUNS_INTERNS.test(title);
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const NUMBER = `(?:\\d{1,2}(?:\\.\\d)?|${WORDS.join("|")})`;
/** "5+ years", "3-5 yrs", "three (3) to five (5) years", "18 months". */
const SPAN = new RegExp(
  `(?<![\\d.,$€£/-])\\b(${NUMBER})\\s*(?:\\(\\s*\\d{1,2}\\s*\\+?\\s*\\))?\\s*\\+?\\s*(?:(?:-|–|—|/|to|or)\\s*(${NUMBER})\\s*(?:\\(\\s*\\d{1,2}\\s*\\))?\\s*\\+?)?\\s*(?:or more\\s+|plus\\s+|full\\s+)?(years?|yrs?|months?)\\b`, "gi");
/** More than this is a company's age or its team's years added up, not what a job asks for. */
const MOST_YEARS = 20;

/** Before the number: a length of time that isn't experience, or the company talking about itself. */
const NOT_ASKED = /\b(for (?:over|more than|nearly|almost|the (?:past|last))|(?:past|last|next|first|every|within|after|ages?|aged)(?: the)?|backed by(?: over| more than| nearly)?)\s*$/i;
/** "With over 15 years of experience, Acme..." is the company; "with more than 2 years applying..." is asked for. */
const BOASTS = /\bwith (?:over|more than|nearly)\s*$/i;
const ABOUT_COMPANY = /\b(we have|we've|we’ve|we bring|our (?:team|company|founders?|leadership|firm)|founded|in business (?:for|since)|celebrat\w*)\b/i;
/** After the number: an age, a contract's length, a degree. */
const NOT_EXPERIENCE = /^['’]?\s*(?:old\b|of age\b|of (?:service|tenure|employment|age)\b|contract\b|fixed\b|degree\b|ago\b|vesting\b|from now\b)/i;
const PREFERRED = /\b(preferred|a plus|nice to have|bonus|ideally|desirable|advantage)\b/i;
/** All experience, not one kind: "SaaS experience not required" says nothing about the rest. */
const NONE_NEEDED = /\bno (?:prior |previous |work |professional |relevant )*experience (?:is )?(?:required|needed|necessary)|\bno experience,? no problem|^[\s•●▪*·–-]*(?:(?:prior|previous|work|professional|relevant) )*experience (?:is )?not (?:required|needed|necessary)|\bfreshers? (?:can|may|are welcome|welcome|are encouraged)/i;
/** Titles that aren't a first job, whatever one line of the description says. */
const SENIOR_TITLE = /\b(senior|sr|principal|staff|lead|head|director|vp|chief|manager)\b/i;
const ENTRY_TITLE = /\b(entry[- ]level|junior|jr|new ?grad(?:uate)?s?|graduate (?:program\w*|scheme|trainee|engineer|analyst|consultant)|early career|freshers?|trainee|apprentice(?:ship)?)\b/i;

const toNumber = (text: string) => {
  const word = WORDS.indexOf(text.toLowerCase());
  return word >= 0 ? word : Number(text);
};

/** The fewest years one line asks for, or null. `sure`: the text is about requirements even if it doesn't say "experience". */
function yearsInLine(line: string, sure: boolean): number | null {
  for (const match of line.matchAll(SPAN)) {
    const before = line.slice(0, match.index);
    // "12 yrs. of experience": that dot doesn't end the sentence.
    const after = line.slice(match.index + match[0].length).replace(/^\./, "");
    if (NOT_ASKED.test(before) || NOT_EXPERIENCE.test(after)) continue;
    // The sentence the number is in: "over 20 years of experience. You have..." is two.
    const start = Math.max(before.lastIndexOf(". "), before.lastIndexOf("! "), before.lastIndexOf("? ")) + 1;
    const sentence = before.slice(start) + match[0] + after.split(/[.!?] /)[0];
    if (ABOUT_COMPANY.test(sentence)) continue;
    // "3+ years in product sales" leading a sentence or list item is a requirement too, as is "You have 8+ years in".
    const leads = /^[\s•●▪*·–-]*(?:you(?: have|['’]ve| bring)\s*)?(?:(?:at least|min(?:imum)?(?: of)?|must have:?|over|more than)\s*)?$/i.test(before.slice(start))
      && (match[0].includes("+") || /^\s*['’]?\s*(?:in|as|with|working|building|leading|managing|selling)\b/i.test(after));
    if (!sure && !leads && !/\b(?:experience|experienced|exp|background|track record)\b/i.test(sentence)) continue;
    const months = match[3].toLowerCase().startsWith("month");
    let low = toNumber(match[1]);
    // "Up to 2 years" asks for none.
    if (/\b(?:up to|less than|under|maximum(?: of)?|max)\s*$/i.test(before)) low = 0;
    const years = Math.floor(months ? low / 12 : low);
    if (years > MOST_YEARS || (years >= 10 && BOASTS.test(before))) continue;
    return years;
  }
  return null;
}

/**
 * The fewest years of experience a job asks for: 3 for "3-5 years", 0 when it asks for none or is
 * entry level, null when it doesn't say. The first requirement counts: boards put the overall one
 * ahead of years with one tool. Years that are only preferred count when nothing else is asked.
 */
export function experienceYears(title: string, description: string): number | null {
  const named = yearsInLine(title, true);
  if (named !== null) return named;
  let preferred: number | null = null;
  let none = false;
  for (const line of description.split("\n")) {
    none ||= NONE_NEEDED.test(line);
    if (!/year|yr|month/i.test(line)) continue;
    const years = yearsInLine(line, false);
    if (years === null) continue;
    if (!PREFERRED.test(line)) return years;
    preferred ??= years;
  }
  if (ENTRY_TITLE.test(title) || (none && !SENIOR_TITLE.test(title))) return 0;
  return preferred;
}
