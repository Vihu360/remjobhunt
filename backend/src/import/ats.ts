import type { Job, Workplace } from "../jobs.ts";
import type { Board } from "./companies.ts";
import { clip, getJson, greenhouseJson, httpsOnly, PERIODS, postedDate, salary, workplaceOf } from "./http.ts";
import { readOwnSite } from "./own-site.ts";
import { MORE_READERS } from "./readers.ts";
import { decodeEntities, guessCategory, htmlToLines, REMOTE } from "./text.ts";
import { parsePay } from "./wellfound.ts";

export type ImportedJob = Job & {
  description: string[];
  /** Remote, hybrid or on-site. Unset means remote, as on the job sites read for companies. */
  workplace?: Workplace;
  /** The company's logo, when the system gives it with the job. https only. */
  companyLogo?: string;
  /** Discovery-site jobs only: the company's name on that site, and the hiring system it said it uses, to find its own board. */
  via?: { companySlug: string; ats: string | null };
};

/** A board job, with whether the board itself calls it remote. */
export type BoardJob = ImportedJob & { remote: boolean };

/** Fetches one company's board: every job, each marked remote, hybrid or on-site. */
export async function fetchBoard(board: Board): Promise<ImportedJob[]> {
  return (await readBoard(board)).map(({ remote, ...job }) => job);
}

/** Posts that collect CVs rather than offer a job, and test posts. */
export const NOT_A_JOB = /talent (community|pool|network)|open application|general application|spontaneous application|future opportunit|join our talent|expression of interest|do not apply|\btest (job|posting|position|role)\b|\(clone\)|\s-\s?clone$/i;

/** What an earlier import saved of a job, by its id on the board: lets a reader skip asking for it again. */
export type KnownJobs = Map<string, Pick<ImportedJob, "description" | "salary" | "postedAt" | "hiresIn"> & { savedType?: string | null }>;

/** Fetches every job on one company's board, remote or not, leaving out posts that only collect CVs. */
export async function readBoard(board: Board, known?: KnownJobs): Promise<BoardJob[]> {
  return (await readAnyPost(board, known)).filter((job) => !NOT_A_JOB.test(job.title) && (board.only !== "remote" || job.workplace !== "onsite"));
}

async function readAnyPost(board: Board, known?: KnownJobs): Promise<BoardJob[]> {
  const base = { company: board.name, source: board.ats };
  const token = encodeURIComponent(board.token);

  if (board.ats === "greenhouse") {
    const data = (await greenhouseJson(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true&pay_transparency=true`)) as { jobs: any[] };
    return data.jobs.flatMap((job): BoardJob[] => {
      const where = String(job.location?.name ?? "");
      const applyUrl = httpsOnly(job.absolute_url);
      if (!applyUrl) return [];
      const postedAt = postedDate(job.first_published ?? job.updated_at);
      if (!postedAt) return [];
      const pay = job.pay_input_ranges?.[0];
      const title = decodeEntities(String(job.title)).trim();
      return [{
        ...base, id: `greenhouse-${token}-${job.id}`, title, ...workplaceOf(null, where),
        category: guessCategory(title, job.departments?.map((d: any) => d.name).join(" ")),
        type: null, hiresIn: clip(where), applyUrl,
        // Greenhouse has no period field: the range's own name says it ("Hourly Expected Pay Range"), else a year.
        salary: pay ? salary(pay.min_cents / 100, pay.max_cents / 100, pay.currency_type, "year", String(pay.title ?? "")) : null,
        postedAt, teamZone: null, coreHours: null,
        description: htmlToLines(String(job.content ?? "")),
      }];
    });
  }

  if (board.ats === "ashby") {
    const data = (await getJson(`https://api.ashbyhq.com/posting-api/job-board/${token}?includeCompensation=true`)) as { jobs: any[] };
    return data.jobs.flatMap((job): BoardJob[] => {
      const places = [job.location, ...(job.secondaryLocations ?? []).map((s: any) => s.location)].filter(Boolean).join("; ");
      // Ashby also marks hybrid jobs isRemote, so the workplace type decides.
      const label = ({ Remote: "remote", Hybrid: "hybrid", OnSite: "onsite" } as const)[job.workplaceType as "Remote"] ?? null;
      const applyUrl = httpsOnly(job.applyUrl) ?? httpsOnly(job.jobUrl);
      if (job.isListed === false || !applyUrl) return [];
      const postedAt = postedDate(job.publishedAt);
      if (!postedAt) return [];
      const pay = job.compensation?.summaryComponents?.find((c: any) => c.compensationType === "Salary");
      const type = ({ FullTime: "Full-time", PartTime: "Part-time", Contract: "Contract", Intern: "Internship", Temporary: "Temporary" } as Record<string, string>)[job.employmentType] ?? null;
      return [{
        ...base, id: `ashby-${token}-${job.id}`, title: String(job.title).trim(), ...workplaceOf(label, places),
        category: guessCategory(job.title, `${job.department ?? ""} ${job.team ?? ""}`),
        type, hiresIn: clip(places || "Remote"), applyUrl,
        salary: pay ? salary(pay.minValue, pay.maxValue, pay.currencyCode, PERIODS[pay.interval]) : null,
        postedAt, teamZone: null, coreHours: null,
        description: htmlToLines(String(job.descriptionHtml ?? "")),
      }];
    });
  }

  if (board.ats === "bamboohr") return readBamboo(board.token, base, known);
  if (board.ats === "website") return readOwnSite(board.token, base, known);
  const reader = MORE_READERS[board.ats];
  if (reader) return reader(board.token, base, known, board.only);
  // A YC company's jobs come from the Y Combinator listing, not from a board read.
  if (board.ats === "ycombinator") throw new Error("Y Combinator jobs are read with the listing");

  const data = (await getJson(`https://api.lever.co/v0/postings/${token}?mode=json`)) as any[];
  return data.flatMap((job): BoardJob[] => {
    const places = (job.categories?.allLocations ?? [job.categories?.location]).filter(Boolean).join("; ");
    const label = ({ remote: "remote", hybrid: "hybrid", onsite: "onsite" } as const)[job.workplaceType as "remote"] ?? null;
    const applyUrl = httpsOnly(job.applyUrl) ?? httpsOnly(job.hostedUrl);
    if (!applyUrl) return [];
    const postedAt = postedDate(job.createdAt);
    if (!postedAt) return [];
    const sections = [job.description ?? "", ...(job.lists ?? []).flatMap((list: any) => [`<p>${list.text}</p>`, `<ul>${list.content}</ul>`]), job.additional ?? ""];
    const pay = job.salaryRange;
    return [{
      ...base, id: `lever-${token}-${job.id}`, title: String(job.text).trim(), ...workplaceOf(label, places),
      category: guessCategory(job.text, `${job.categories?.department ?? ""} ${job.categories?.team ?? ""}`),
      type: job.categories?.commitment ?? null, hiresIn: clip(places || "Remote"), applyUrl,
      salary: pay ? salary(pay.min, pay.max, pay.currency, PERIODS[pay.interval]) : null,
      postedAt, teamZone: null, coreHours: null,
      description: htmlToLines(sections.join("\n")),
    }];
  });
}

/**
 * BambooHR: one subdomain a company. The list says where each job is done (0 office,
 * 1 remote, 2 hybrid); the description, pay and date are on each job's own page, which is
 * read only for jobs an earlier import hasn't saved.
 */
async function readBamboo(token: string, base: { company: string; source: Board["ats"] }, known?: KnownJobs): Promise<BoardJob[]> {
  const host = `https://${encodeURIComponent(token.toLowerCase())}.bamboohr.com`;
  const list = ((await getJson(`${host}/careers/list`)) as { result?: any[] }).result ?? [];
  const workplaceOf = (job: any): Workplace =>
    String(job.locationType) === "1" || job.isRemote === true ? "remote" : String(job.locationType) === "2" ? "hybrid" : "onsite";

  const jobs: BoardJob[] = [];
  const queue = [...list];
  async function worker() {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const id = String(job.id);
      const workplace = workplaceOf(job);
      const remote = workplace === "remote";
      const saved = known?.get(id);
      const title = decodeEntities(String(job.jobOpeningName ?? "")).trim();
      if (!title) continue;
      if (saved) {
        jobs.push({
          ...base, id: `bamboohr-${encodeURIComponent(token.toLowerCase())}-${id}`, title, remote,
          workplace,
          category: guessCategory(title, String(job.departmentLabel ?? "")),
          type: job.employmentStatusLabel ?? null, applyUrl: `${host}/careers/${encodeURIComponent(id)}`,
          teamZone: null, coreHours: null, ...saved,
        });
        continue;
      }
      const detail = ((await getJson(`${host}/careers/${encodeURIComponent(id)}/detail`)) as any)?.result?.jobOpening ?? {};
      if (detail.jobOpeningStatus && detail.jobOpeningStatus !== "Open") continue;
      const place = detail.atsLocation ?? job.atsLocation ?? {};
      const postedAt = postedDate(detail.datePosted);
      if (!postedAt) continue;
      const area = [place.state ?? place.province, place.country].filter(Boolean).join(", ");
      // An office job's place: the city and state from the list, with the country when given.
      const office = [place.city ?? job.location?.city, place.state ?? place.province ?? job.location?.state, place.country]
        .filter(Boolean).join(", ");
      jobs.push({
        ...base, id: `bamboohr-${encodeURIComponent(token.toLowerCase())}-${id}`, title, remote,
        workplace,
        category: guessCategory(title, String(detail.departmentLabel ?? job.departmentLabel ?? "")),
        type: detail.employmentStatusLabel ?? job.employmentStatusLabel ?? null,
        // A remote job's location on BambooHR is where the hire is based, so it limits who can apply.
        hiresIn: clip(remote ? (area ? `Remote, ${area}` : "Remote") : workplace === "hybrid" ? `Hybrid${office ? `, ${office}` : ""}` : office || "On-site"),
        applyUrl: `${host}/careers/${encodeURIComponent(id)}`,
        salary: parsePay(detail.compensation),
        postedAt, teamZone: null, coreHours: null,
        description: htmlToLines(String(detail.description ?? "")),
      });
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  return jobs;
}
