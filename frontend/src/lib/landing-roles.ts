import type { Landing } from "./landing";
import type { CategoryId } from "./jobs";
import { SITE_NAME } from "./site";

/**
 * Pages of remote jobs for one type of work: /remote-jobs/engineering. Only for types with plenty of remote jobs,
 * so none is a thin page. `work` is the type in a sentence: "remote software engineering jobs".
 */
const ROLES: { id: CategoryId; label: string; work: string; roles: string; question: string; answer: string }[] = [
  {
    id: "engineering", label: "Software engineering", work: "software engineering",
    roles: "Frontend, backend, full-stack, mobile, DevOps and QA roles",
    question: "Which time zone do remote engineering teams work in?",
    answer: "It depends on the team, and the listing usually says. Many ask for three or four hours of overlap with a main office rather than a full matching day. If a listing names countries, that is about where the company can employ you, which is separate from the hours it keeps.",
  },
  {
    id: "data", label: "Data and AI", work: "data and AI",
    roles: "Data analyst, data scientist, data engineer and machine learning roles",
    question: "What is the difference between data analyst, data scientist and data engineer jobs?",
    answer: "Analysts answer business questions with existing data, mostly in SQL and dashboards. Data scientists build statistical and machine learning models. Data engineers build the pipelines and storage both depend on. Titles overlap between companies, so go by the tasks in the listing.",
  },
  {
    id: "design", label: "Design", work: "design",
    roles: "Product, UX, UI, brand and graphic design roles",
    question: "Do remote design jobs ask for a portfolio?",
    answer: "Nearly all do. Two or three case studies that show the problem, your part in it and what changed work better than a large gallery. Remote teams look closely at how you explain decisions in writing, because much of the work is reviewed that way.",
  },
  {
    id: "product", label: "Product", work: "product",
    roles: "Product manager, product owner and product operations roles",
    question: "Can you become a remote product manager without experience?",
    answer: "It is hard to start there directly. Most people move into product from engineering, design, support or analysis inside a company that already knows them. Associate product manager roles exist but are few, so moving across from your current job is often the shorter route.",
  },
  {
    id: "marketing", label: "Marketing", work: "marketing",
    roles: "Content, SEO, growth, paid media, brand and product marketing roles",
    question: "Which marketing jobs are most often remote?",
    answer: "Work that happens online and can be measured suits remote teams best: content, SEO, email, paid media and marketing operations. Event and field marketing roles are listed as remote too, but usually involve regular travel.",
  },
  {
    id: "sales", label: "Sales", work: "sales",
    roles: "Account executive, sales development, account management and sales engineering roles",
    question: "Does pay in remote sales listings include commission?",
    answer: "Sometimes. Some companies publish base salary, others on-target earnings (OTE), which is base plus commission at full quota. The two can be far apart, so check which one a listing means and ask how many of the team reach quota.",
  },
  {
    id: "support", label: "Customer support", work: "customer support",
    roles: "Customer support, customer success and technical support roles",
    question: "Do remote customer support jobs mean working shifts?",
    answer: "Often. Teams that cover many time zones hire in each region so people can work their own daytime, while smaller teams may ask for evenings or weekends. Look for the hours or time zone in the listing before you apply.",
  },
  {
    id: "operations", label: "Operations", work: "operations",
    roles: "Business operations, project management, administration and executive assistant roles",
    question: "What counts as a remote operations job?",
    answer: "The work that keeps a company running: project and program management, business operations, administration and assistant roles. Titles vary a lot between companies, so searching by task finds more than searching by one title.",
  },
  {
    id: "finance", label: "Finance and legal", work: "finance and legal",
    roles: "Accounting, financial planning, payroll, tax, compliance and legal roles",
    question: "Do remote finance and legal jobs need a local licence?",
    answer: "Some do. Audit, tax and legal roles often ask for a qualification from the country or state they cover, such as a CPA or bar admission. Bookkeeping, financial planning and payroll roles ask for it less often.",
  },
  {
    id: "people", label: "People and recruiting", work: "HR and recruiting",
    roles: "Recruiter, HR business partner, people operations and learning roles",
    question: "Are remote recruiting jobs permanent or contract?",
    answer: "Both are common. Companies often bring in contract recruiters for a hiring push and keep a smaller permanent team. The job type is on the listing whenever the company states it.",
  },
  {
    id: "healthcare", label: "Healthcare", work: "healthcare",
    roles: "Telehealth, therapy, nursing, medical coding and care coordination roles",
    question: "Can you work in healthcare remotely from any state or country?",
    answer: "Usually not for clinical work. Therapists, nurses and doctors generally need a licence where the patient is, so listings name the states or countries they accept. Medical coding, billing and care coordination are more flexible.",
  },
  {
    id: "education", label: "Education", work: "education",
    roles: "Online teaching, tutoring, curriculum and instructional design roles",
    question: "Do remote teaching jobs need a teaching certificate?",
    answer: "Online schools usually ask for one, often from the state or country they teach in. Tutoring, curriculum writing and instructional design more often ask for subject knowledge and experience instead.",
  },
];

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Remote jobs for people starting out: "remote jobs no experience", "entry level remote jobs". */
const ENTRY_LEVEL: Landing = {
  path: "/remote-jobs/entry-level",
  place: "",
  label: "Entry level",
  lang: "en",
  countries: [],
  narrowed: { experience: ["0-1"] },
  work: "entry-level",
  title: `Entry-Level Remote Jobs, No or Little Experience · ${SITE_NAME}`,
  description: "Entry-level remote jobs that ask for no experience or up to one year, straight from company careers pages. Apply on the company’s own site. Updated every hour.",
  h1: "Entry-level remote jobs",
  intro: "Remote jobs for people starting out or changing careers: each asks for no experience, or for a year at most. Pay is shown whenever the company publishes a range.",
  faq: [
    {
      question: "Can I get a remote job with no experience?",
      answer: "Yes, but there are fewer of them and they fill quickly. This page lists jobs whose description asks for a year of experience or less. Read the description before you apply: some want a degree, a certificate or a language instead.",
    },
    {
      question: "How do I apply for a remote job without experience?",
      answer: "Apply soon after a job is posted, and show work in place of job titles: a small project, coursework, volunteering, or customer work you’ve done in person. Remote teams rely on writing, so a short, clear application helps.",
    },
  ],
};

const INTERNSHIPS: Landing = {
  path: "/remote-jobs/internships",
  place: "",
  label: "Internships",
  lang: "en",
  countries: [],
  narrowed: { kind: "internship" },
  work: "internship",
  title: `Remote Internships, Open Now · ${SITE_NAME}`,
  description: "Remote internships you can do from home, straight from company careers pages. Apply on the company’s own site. Updated every hour.",
  h1: "Remote internships",
  intro: "Internships you can do from home, in software, marketing, design and other work. Each comes from the company’s own careers page.",
  faq: [
    {
      question: "When should I apply for a remote summer internship?",
      answer: "Early. Large companies often open summer internships the autumn before, while startups tend to post them in spring, closer to the start. Every internship here was posted recently, so check back through the year.",
    },
    {
      question: "Can I do a remote internship from another country?",
      answer: "Only if the company can take you on there. Each listing shows the countries it hires in, and some also ask that you’re enrolled at a university or already have the right to work in that country.",
    },
  ],
};

const LEGAL: Landing = {
  path: "/remote-jobs/legal",
  place: "",
  label: "Legal",
  lang: "en",
  countries: [],
  narrowed: { topic: "legal" },
  work: "legal",
  title: `Remote Legal Jobs: Attorney, Counsel & Paralegal · ${SITE_NAME}`,
  description: "Remote legal jobs for attorneys, in-house counsel and paralegals, straight from company careers pages, with pay ranges whenever they’re published. Updated every hour.",
  h1: "Remote legal jobs",
  intro: "Attorney, in-house counsel, paralegal and legal operations roles you can do from home. Pay is shown whenever the company publishes a range.",
  faq: [
    {
      question: "Do I need to be admitted to the bar where the company is?",
      answer: "For attorney and counsel roles, usually in the state or country the listing names; some companies accept admission in any US state for in-house work. Paralegal, contracts and legal operations roles rarely need it. The description says which.",
    },
    {
      question: "Can paralegals work remotely?",
      answer: "Yes. Contract review, legal research, filing and document work are all done remotely, at law firms, legal services companies and in-house teams. Some roles still ask for a certain state or time zone because of court filings.",
    },
  ],
};

export const ROLE_LANDINGS: Landing[] = [...ROLES.map(({ id, label, work, roles, question, answer }): Landing => ({
  path: `/remote-jobs/${id}`,
  place: "",
  label,
  lang: "en",
  countries: [],
  category: id,
  work,
  title: `Remote ${work.replace(/\b(?!and\b)[a-z]/g, (c) => c.toUpperCase())} Jobs, Hiring Now · ${SITE_NAME}`,
  description: `Remote ${work} jobs straight from company careers pages, with pay ranges whenever the company publishes them. Updated every hour.`,
  h1: `Remote ${work} jobs`,
  intro: `${capital(roles)} you can do from home, from startups and established companies. Pay is shown whenever the company publishes a range.`,
  faq: [{ question, answer }],
})), ENTRY_LEVEL, INTERNSHIPS, LEGAL];
