import { LANDINGS } from "@/lib/landing";
import { absolute, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

/**
 * /llms.txt (https://llmstxt.org): a plain summary of the site for AI assistants and answer engines,
 * with the pages worth citing. Written by hand; it changes only when the site does.
 */
export function GET() {
  const text = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} is a job board for remote, hybrid and startup jobs. It reads open jobs from the public careers pages companies run on hiring systems such as Greenhouse, Lever, Ashby, Workday, Workable, SmartRecruiters and BambooHR, and from Y Combinator startups. Jobs are refreshed every hour and leave the site when the company closes them, or 15 days after they were posted. Applications always go to the company's own careers page: ${SITE_NAME} is not a recruiter and charges job seekers nothing to browse.

Each job lists where the company can hire (countries, regions such as Europe or Asia-Pacific, or anywhere in the world), whether it is remote, hybrid or on-site, the years of experience asked for, and the pay range whenever the company publishes one.

## Remote jobs by place

${LANDINGS.map((l) => `- [${l.h1}](${absolute(l.path)}): ${l.description}`).join("\n")}

## Main pages

- [All open jobs](${absolute("/jobs")}): every job, with filters for country, type of work, experience, pay and how recently it was posted.
- [Companies](${absolute("/companies")}): every company tracked, with its open roles.

## Optional

- [Sitemap](${absolute("/sitemap.xml")}): every job and company page.
`;
  return new Response(text, { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
