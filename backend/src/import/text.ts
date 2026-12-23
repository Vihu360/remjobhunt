import type { CategoryId } from "../jobs.ts";

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”",
  ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·", trade: "™", reg: "®", copy: "©", euro: "€", pound: "£",
};

export function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/**
 * Job descriptions arrive as HTML written by other companies. We keep only the
 * words, as lines (list items start with "• "), so none of it is ever rendered as markup.
 */
export function htmlToLines(html: string, maxChars = 10_000) {
  let s = /&lt;[a-z/]/i.test(html) ? decodeEntities(html) : html; // Greenhouse escapes its HTML once
  s = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|ul|ol|li|h[1-6]|tr|section|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  const lines: string[] = [];
  let total = 0;
  for (const raw of decodeEntities(s).split("\n")) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || line === "•") continue;
    if (total + line.length > maxChars) break;
    lines.push(line);
    total += line.length;
  }
  return lines;
}

/**
 * Title words to categories, first match wins: specific phrases come before the broad words they
 * contain ("sales associate" is retail, "pharmacy technician" healthcare, "security officer" not
 * software).
 */
const RULES: [CategoryId, RegExp][] = [
  ["product", /\b(product manag|product owner|product lead|head of product|vp,? product|product operations|product director)/],
  ["retail", /\b(retail|store (manager|associate|lead|director)|sales associate|sales floor|cashier|key ?holder|merchandis|visual merchand|stock (associate|clerk)|stocker|boutique|salon|stylist|hair ?dresser|barber|nail tech|esthetician|cosmetolog|beauty advisor|spa (therapist|attendant)|massage therapist)/],
  ["security", /\b(security (officer|guard|patrol|supervisor)|guard\b|police|firefight|corrections officer|loss prevention|asset protection|public safety|patrol officer|emergency dispatch)/],
  ["healthcare", /\b(nurse|nursing|\brn\b|\blpn\b|\bcna\b|physician|doctor|surgeon|medical (assistant|director|officer)|clinician|clinical (nurse|director|manager|supervisor|specialist|coordinator)|therapist|therapy|pharmac|dental|dentist|hygienist|caregiver|care ?giver|patient|home health|health aide|radiolog|sonograph|phlebotom|paramedic|\bemt\b|psychiatr|psycholog|veterinar|vet tech|behavior technician|\brbt\b|\bbcba\b|care (assistant|worker|coordinator)|optometr|audiolog|midwi|dietitian|medical|healthcare|hospital)/],
  ["design", /\b(designer|\bux\b|\bui\b|user research|creative director|art director|illustrat|graphic|brand design|motion design)/],
  ["hardware", /\b(data cent(er|re)|mechanical|electrical engineer|civil engineer|structural|chemical engineer|hardware|process engineer|quality engineer|industrial engineer|aerospace|automotive engineer|\brf\b|mechatronic|manufacturing engineer|project engineer|field engineer|design engineer|biomedical engineer|asic|fpga|silicon|circuit|power engineer|controls engineer|environmental engineer|geotechnical|piping)/],
  ["data", /\b(data (scien|engineer|analy|architect|platform|governance)|machine learning|\bml\b|\bai\b|artificial intelligence|analytics|business intelligence|\bbi\b|deep learning|\bllm|computer vision|\bnlp\b|data\b)/],
  ["engineering", /\b(software|developer|devops|\bsre\b|site reliability|full[- ]?stack|front[- ]?end|back[- ]?end|mobile|\bios\b|android|programmer|\bqa\b|test automation|cloud|platform|security engineer|cyber|infosec|it support|it specialist|it manager|helpdesk|help desk|sysadmin|system(s)? administrator|network (engineer|administrator)|technical writer|web|engineer|architect|tech lead|technical lead)/],
  ["sales", /\b(sales|account executive|account manager|business development|partnership|pre-?sales|account director|channel|renewal|alliance|seller|partner manager|go-to-market|\bgtm\b|bdr\b|sdr\b)/],
  ["marketing", /\b(marketing|growth|content|seo|communications|social media|copywrit|events|demand gen|public relations|\bpr\b)/],
  ["support", /\b(customer (support|service|success|experience|care)|support (specialist|agent|representative|engineer)|call cent(er|re)|client services|technical account|onboarding|implementation|community)/],
  ["education", /\b(teacher|teaching|tutor|instructor|professor|lecturer|education|school|curriculum|principal|faculty|academic|paraprofessional|childcare|child care|early childhood|daycare|preschool|librarian|coach\b)/],
  ["hospitality", /\b(chef|cook\b|kitchen|restaurant|server\b|waiter|waitress|bartender|barista|host\b|hostess|dishwasher|food|catering|hotel|housekeep|front desk|guest (service|relations|experience)|concierge|hospitality|baker|culinary|banquet|crew member)/],
  ["logistics", /\b(driver|\bcdl\b|truck|delivery|courier|logistics|warehouse|forklift|shipping|receiving|dispatch|fleet|freight|supply chain|picker|packer|material handler|transportation|chauffeur|pilot\b|loader|inventory)/],
  ["manufacturing", /\b(manufactur|production|assembl|machine operator|operator\b|fabricat|machinist|\bcnc\b|quality (control|inspector|technician)|inspector|plant (manager|supervisor)|packaging|line (lead|worker))/],
  ["trades", /\b(electrician|plumb|hvac|technician|mechanic|carpenter|welder|welding|maintenance|repair|installer|construction|painter|roofer|landscap|janitor|custodian|cleaner|cleaning|facilities|groundskeep|pipefitter|millwright|apprentice|journeyman|handyman|superintendent|foreman)/],
  ["realestate", /\b(real estate|realtor|property manag|leasing|estate agent|land acquisition|broker\b|appraiser|title (officer|examiner))/],
  ["finance", /\b(financ|accounting|accountant|bookkeep|payroll|\btax|audit|controller|treasury|fp&a|actuar|underwrit|bank|teller|loan|credit|investment|mortgage|insurance|claims|legal|counsel|attorney|lawyer|paralegal|compliance|contracts? manager|billing|accounts (payable|receivable)|cpa\b)/],
  ["people", /\b(recruit|talent acquisition|sourcer|\bhr\b|human resources|people (operations|ops|partner|team)|benefits|compensation|learning (and|&) development|\bl&d\b|hrbp)/],
  ["science", /\b(scientist|research(er)?|laboratory|\blab\b|chemist|biolog|physicist|geolog|r&d|postdoc|microbiolog|pharmacolog|toxicolog)/],
  ["operations", /\b(operations|executive assistant|administrative|\badmin\b|office manager|receptionist|coordinator|chief of staff|project manager|program manager|procurement|purchasing|business analyst|strategy|consultant|\bit\b|workplace|general manager|director)/],
];

/** Sorts a job into one of our types from its title first, then its department. */
export function guessCategory(title: string, department = ""): CategoryId {
  for (const text of [title, department]) {
    const lower = text.toLowerCase();
    for (const [category, pattern] of RULES) if (pattern.test(lower)) return category;
  }
  return "other";
}

export const REMOTE = /\b(remote|anywhere|home[- ]based|work from home|distributed)\b/i;
