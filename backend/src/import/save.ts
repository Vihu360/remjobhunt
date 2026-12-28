import { prisma } from "../db.ts";
import type { Prisma } from "../generated/prisma/client.ts";
import { parseLocation, placesOf, type CityPlace } from "../geo.ts";
import type { Salary } from "../jobs.ts";
import type { ImportedJob } from "./ats.ts";
import type { Board } from "./companies.ts";
import { companyIdentity } from "./direct-boards.ts";
import { experienceYears, isInternship } from "./experience.ts";
import { pastShowing } from "./http.ts";
import { withoutRemote } from "./titles.ts";

type Tx = Prisma.TransactionClient;
export type Origin = "curated" | "wellfound" | "weworkremotely" | "ycombinator" | "remoteok" | "nextleap" | "remjobs" | "commoncrawl" | "portfolio" | "hackernews" | "website" | "workingnomads" | "himalayas" | "atslist";

/** "Acme Labs, Inc." → "acme-labs-inc". */
export const companySlug = (name: string) => companyIdentity(name).replace(/ /g, "-") || "company";

/** The slug of a board's company. One that shares its name with another has its website in it: "vegaclaims-com", "florence-care-nl". */
export function boardCompanySlug({ name, website }: Pick<Board, "name" | "website">) {
  const slug = companySlug(name);
  if (!website) return slug;
  const host = new URL(website).hostname.toLowerCase().replace(/^www\./, "").replace(/[^a-z0-9]+/g, "-");
  return host.startsWith(slug) ? host : `${slug}-${host}`;
}

/** The board's row, made along with its company when new. A board on our own list stays "curated". */
export async function ensureBoard(tx: Tx, board: Board, origin: Origin, careersUrl: string | null = null) {
  const company = await tx.company.upsert({
    where: { slug: boardCompanySlug(board) },
    create: { slug: boardCompanySlug(board), name: board.name, careersUrl, ...(board.website && { websiteUrl: board.website }) },
    update: careersUrl ? { careersUrl } : {},
  });
  const existing = await tx.board.findUnique({ where: { ats_token: { ats: board.ats, token: board.token } } });
  if (existing) {
    if (existing.companyId !== company.id || (origin === "curated" && existing.origin !== "curated")) {
      return tx.board.update({ where: { id: existing.id }, data: { companyId: company.id, ...(origin === "curated" && { origin }) } });
    }
    return existing;
  }
  return tx.board.create({ data: { companyId: company.id, ats: board.ats, token: board.token, origin } });
}

const HOURS_A_YEAR = 2080;
/** Yearly pay in US dollars. Other currencies aren't converted, so they get no figure. */
export function usdYear(salary: Salary | null, which: "min" | "max") {
  if (!salary || salary.currency !== "USD") return null;
  const perYear = { year: 1, month: 12, hour: HOURS_A_YEAR }[salary.period];
  const value = Math.round(salary[which] * perYear);
  return value > 0 && value < 2_000_000_000 ? value : null;
}

/** Pay too big for the salary columns is a misread: the job is saved without it, not dropped with its board. */
function fitPay(job: ImportedJob): ImportedJob {
  const { salary } = job;
  if (!salary) return job;
  const fits = [salary.min, salary.max].every((n) => Number.isFinite(n) && n > 0 && n < 1e12);
  return fits ? job : { ...job, salary: null };
}

/** Boards saved at once: under half the database connections, so the site and discovery always find one free. */
const SAVES_AT_ONCE = 4;
let saving = 0;
const waiting: (() => void)[] = [];
/** Runs one save when it's its turn. The wait is out here, before a transaction starts, so it can't time out. */
async function inTurn<T>(save: () => Promise<T>): Promise<T> {
  if (saving < SAVES_AT_ONCE) saving++;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await save();
  } finally {
    // The next in line takes this place over; with nobody waiting it's free again.
    const next = waiting.shift();
    if (next) next();
    else saving--;
  }
}

/** Cities already in the table, as "GB london": each is only added once. */
const knownCities = new Set<string>();
/** Adds cities not seen before. Outside a job save's transaction, and in one order, so two boards naming the same new city don't wait on each other. */
async function addCities(cities: CityPlace[]) {
  const fresh = new Map(cities.map((c) => [`${c.country} ${c.slug}`, c]).filter(([key]) => !knownCities.has(key as string)) as [string, CityPlace][]);
  if (!fresh.size) return;
  const rows = [...fresh].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, city]) => ({ countryCode: city.country, slug: city.slug, name: city.name }));
  await prisma.city.createMany({ data: rows, skipDuplicates: true });
  for (const key of fresh.keys()) knownCities.add(key);
}

/** A board read that worked: its jobs are saved, except those too old to show, and the ones it no longer lists are closed. */
export async function saveBoardJobs(board: Board, origin: Origin, jobs: ImportedJob[]) {
  const prefix = `${board.ats}-${encodeURIComponent(board.token)}-`;
  return inTurn(async () => {
    // Read from the texts before the transaction: on a large board this takes a while, and would hold a connection.
    const listed = [...new Map(jobs.map((job) => [job.id, fitPay(job)])).values()];
    const externalId = (job: ImportedJob) => (job.id.startsWith(prefix) ? job.id.slice(prefix.length) : job.id);
    // Too old for the site: only remembered, in old_jobs.
    const old = listed.filter((job) => pastShowing(job.postedAt))
      .map((job) => ({ externalId: externalId(job), postedAt: new Date(job.postedAt), locationText: job.hiresIn, employmentType: job.type }));
    const rows = listed.filter((job) => !pastShowing(job.postedAt)).map((job) => {
      const place = parseLocation(job.hiresIn);
      const workplace = job.workplace ?? "remote";
      const usdMax = usdYear(job.salary, "max");
      const description = job.description.join("\n");
      return {
        public_id: job.id,
        external_id: externalId(job),
        // Only where the job shows as remote anyway: on any other, those words are all that says so.
        title: workplace === "remote" ? withoutRemote(job.title) : job.title,
        category: job.category,
        employment_type: job.type,
        apply_url: job.applyUrl,
        description,
        internship: isInternship(job.title, job.type),
        experience_years: experienceYears(job.title, description),
        location_text: job.hiresIn,
        workplace,
        // A hybrid job means living near its office, so it's never open to anyone anywhere.
        anywhere: workplace === "remote" && place.anywhere,
        countries: place.countries,
        regions: place.regions,
        salary_min: job.salary?.min ?? null,
        salary_max: job.salary?.max ?? null,
        salary_currency: job.salary?.currency ?? null,
        salary_period: job.salary?.period ?? null,
        usd_min: usdYear(job.salary, "min"),
        usd_max: usdMax,
        pay_sort: usdMax ?? -1,
        posted_at: job.postedAt,
      };
    });
    const links = rows.flatMap((r) => placesOf(r.location_text).map((city) => ({ external_id: r.external_id, ...city })));
    await addCities(links);
    return prisma.$transaction(async (tx) => {
      const row = await ensureBoard(tx, board, origin);
      // A logo given with the jobs is the company's, unless it has one already.
      const logo = jobs.find((job) => job.companyLogo)?.companyLogo;
      if (logo) await tx.company.updateMany({ where: { id: row.companyId, logoUrl: null }, data: { logoUrl: logo, logoCheckedAt: new Date() } });

      let changed = 0;
      if (rows.length) {
        // Y Combinator's job ids stay the same when a company's page there gets a new address, which makes
        // it a new board: its jobs move along, as public_id can't be saved twice.
        await tx.job.updateMany({
          where: { publicId: { in: rows.map((r) => r.public_id) }, boardId: { not: row.id }, board: { ats: board.ats } },
          data: { boardId: row.id },
        });
        changed = await tx.$executeRaw`
          INSERT INTO jobs (public_id, board_id, external_id, company_id, company_name, title, category,
            employment_type, apply_url, description, workplace, location_text, anywhere, countries, regions,
            salary_min, salary_max, salary_currency, salary_period, salary_usd_year_min, salary_usd_year_max,
            pay_sort, posted_at, internship, experience_years)
          SELECT r.public_id, ${row.id}, r.external_id, ${row.companyId}, ${board.name}, r.title, r.category::"Category",
            r.employment_type, r.apply_url, r.description, r.workplace::"Workplace", r.location_text, r.anywhere,
            array(SELECT jsonb_array_elements_text(r.countries)), array(SELECT jsonb_array_elements_text(r.regions)),
            r.salary_min, r.salary_max, r.salary_currency, r.salary_period::"PayPeriod", r.usd_min, r.usd_max,
            r.pay_sort, r.posted_at, r.internship, r.experience_years
          FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(
            public_id text, external_id text, title text, category text, employment_type text, apply_url text,
            description text, workplace text, location_text text, anywhere boolean, countries jsonb, regions jsonb,
            salary_min numeric, salary_max numeric, salary_currency text, salary_period text,
            usd_min int, usd_max int, pay_sort int, posted_at timestamptz,
            internship boolean, experience_years smallint)
          ON CONFLICT (board_id, external_id) DO UPDATE SET
            company_id = excluded.company_id, company_name = excluded.company_name, title = excluded.title,
            category = excluded.category, employment_type = excluded.employment_type, apply_url = excluded.apply_url,
            description = excluded.description, workplace = excluded.workplace, location_text = excluded.location_text,
            anywhere = excluded.anywhere,
            countries = excluded.countries, regions = excluded.regions, salary_min = excluded.salary_min,
            salary_max = excluded.salary_max, salary_currency = excluded.salary_currency,
            salary_period = excluded.salary_period, salary_usd_year_min = excluded.salary_usd_year_min,
            salary_usd_year_max = excluded.salary_usd_year_max, pay_sort = excluded.pay_sort,
            posted_at = excluded.posted_at, internship = excluded.internship,
            experience_years = excluded.experience_years, last_seen_at = now(), closed_at = NULL
          -- Unchanged jobs aren't rewritten, so hourly imports don't churn the table and its search index.
          WHERE jobs.closed_at IS NOT NULL
            OR (jobs.company_id, jobs.company_name, jobs.title, jobs.category, jobs.employment_type, jobs.apply_url,
                jobs.description, jobs.workplace, jobs.location_text, jobs.anywhere, jobs.countries, jobs.regions, jobs.salary_min,
                jobs.salary_max, jobs.salary_currency, jobs.salary_period, jobs.posted_at, jobs.internship, jobs.experience_years)
               IS DISTINCT FROM
               (excluded.company_id, excluded.company_name, excluded.title, excluded.category, excluded.employment_type,
                excluded.apply_url, excluded.description, excluded.workplace, excluded.location_text, excluded.anywhere, excluded.countries,
                excluded.regions, excluded.salary_min, excluded.salary_max, excluded.salary_currency,
                excluded.salary_period, excluded.posted_at, excluded.internship, excluded.experience_years)`;
      }

      // Each job's cities, as its location names them now. Only what changed is written.
      if (rows.length) {
        await tx.$executeRaw`
          WITH want AS (
            SELECT j.id AS job_id, c.id AS city_id
            FROM jsonb_to_recordset(${JSON.stringify(links)}::jsonb) AS l(external_id text, country text, slug text)
              JOIN jobs j ON j.board_id = ${row.id} AND j.external_id = l.external_id
              JOIN cities c ON c.country_code = l.country AND c.slug = l.slug
          ), gone AS (
            DELETE FROM job_cities jc USING jobs j
            WHERE j.id = jc.job_id AND j.board_id = ${row.id} AND j.closed_at IS NULL
              AND NOT EXISTS (SELECT 1 FROM want w WHERE w.job_id = jc.job_id AND w.city_id = jc.city_id)
          )
          INSERT INTO job_cities (job_id, city_id) SELECT job_id, city_id FROM want ON CONFLICT DO NOTHING`;
      }

      await tx.oldJob.deleteMany({ where: { boardId: row.id } });
      if (old.length) await tx.oldJob.createMany({ data: old.map((job) => ({ boardId: row.id, ...job })), skipDuplicates: true });

      // One that has grown old isn't closed while its board lists it: the daily clean-up deletes it.
      const closed = await tx.job.updateMany({
        where: { boardId: row.id, closedAt: null, externalId: { notIn: [...rows.map((r) => r.external_id), ...old.map((job) => job.externalId)] } },
        data: { closedAt: new Date() },
      });
      await tx.board.update({
        where: { id: row.id },
        data: { active: true, lastCheckedAt: new Date(), lastOk: true, lastOkAt: new Date(), lastError: null, lastJobCount: listed.length },
      });
      return { listed: rows.length, changed, closed: closed.count, companyId: row.companyId };
    }, { maxWait: 60_000, timeout: 60_000 });
  });
}

/** How long a board may keep failing before its jobs are taken off the site. */
export const FAILING_HOURS = 48;
/** Fewer boards than this on a hiring system can't tell an outage from a company that left. */
const OUTAGE_BOARDS = 5;

/**
 * Whether a whole hiring system is down or refusing us, rather than one company's board gone: at most
 * half the boards we have ever read there answered in the last FAILING_HOURS.
 */
async function systemDown(tx: Tx, ats: Board["ats"]) {
  const known = { ats, active: true, lastOkAt: { not: null } };
  const boards = await tx.board.count({ where: known });
  if (boards < OUTAGE_BOARDS) return false;
  const answering = await tx.board.count({ where: { ...known, lastOkAt: { gte: new Date(Date.now() - FAILING_HOURS * 3_600_000) } } });
  return answering * 2 <= boards;
}

/**
 * A board read that failed: its jobs stay as they were, so one bad read doesn't empty a company.
 * After FAILING_HOURS without a good read (a deleted board, a company that moved hiring system)
 * its jobs are closed. They open again if the board comes back. While its whole hiring system is down
 * nothing is closed: the jobs are most likely still open, and the site stops showing them after SHOW_DAYS anyway.
 */
export async function saveBoardFailure(board: Board, origin: Origin, error: string) {
  return inTurn(() => prisma.$transaction(async (tx) => {
    const row = await ensureBoard(tx, board, origin);
    await tx.board.update({ where: { id: row.id }, data: { lastCheckedAt: new Date(), lastOk: false, lastError: error.slice(0, 500) } });
    const since = row.lastOkAt ?? row.createdAt;
    if (Date.now() - since.getTime() < FAILING_HOURS * 3_600_000) return { closed: 0 };
    if (await systemDown(tx, board.ats)) return { closed: 0 };
    const closed = await tx.job.updateMany({ where: { boardId: row.id, closedAt: null }, data: { closedAt: new Date() } });
    return { closed: closed.count };
  }, { maxWait: 60_000 }));
}

/** Closes the jobs of boards no longer on our list or found for a Wellfound company. */
export async function closeDroppedBoards(keep: Board[]) {
  const keys = new Set(keep.map((b) => `${b.ats}:${b.token}`));
  const boards = await prisma.board.findMany({ where: { active: true }, select: { id: true, ats: true, token: true } });
  const dropped = boards.filter((b) => !keys.has(`${b.ats}:${b.token}`)).map((b) => b.id);
  if (!dropped.length) return 0;
  await prisma.board.updateMany({ where: { id: { in: dropped } }, data: { active: false } });
  const closed = await prisma.job.updateMany({ where: { boardId: { in: dropped }, closedAt: null }, data: { closedAt: new Date() } });
  return closed.count;
}

/**
 * Apply links on a hiring system or job site (Postgres regex, any case). Any other link is on the
 * company's own site, such as acme.com/careers/123, and is preferred. Exported for tests.
 */
export const HIRING_SYSTEM_LINK = "^https?://([^/?#]+[.])?(greenhouse[.]io|ashbyhq[.]com|lever[.]co|bamboohr[.]com|myworkdayjobs[.]com|myworkdaysite[.]com"
  + "|workable[.]com|smartrecruiters[.]com|personio[.](de|com)|recruitee[.]com|breezy[.]hr|rippling[.]com|gem[.]com|teamtailor[.]com|pinpointhq[.]com"
  + "|oraclecloud[.]com|keka[.]com|zohorecruit[.][a-z.]+|hibob[.]com|applytojob[.]com|paylocity[.]com|ycombinator[.]com)([:/?#]|$)";

/**
 * Hides open jobs that are the same role: same company, title (ignoring case and punctuation),
 * city and workplace, whatever the pay. One that applies on the company's own site is shown first,
 * a hiring system's link being the fallback; then the fullest (with pay, then with a description,
 * then the newest); the others point to it. Recomputed after each import, across all
 * boards, so it also catches a company's role on two systems. Returns how many open jobs are hidden.
 */
export async function markDuplicates() {
  await prisma.$transaction([
    prisma.$executeRaw`
      WITH ranked AS (
        SELECT id, first_value(id) OVER (
          PARTITION BY company_id,
            btrim(lower(regexp_replace(title, '[^[:alnum:]]+', ' ', 'g'))),
            -- The city: the location's first part, without "Remote", "Hybrid" or "On-site".
            lower(btrim(split_part(regexp_replace(location_text, '\\m(remote|hybrid|on-?site)\\M[[:space:],:;()-]*', '', 'gi'), ',', 1))),
            workplace
          ORDER BY (coalesce(company_apply_url, apply_url) ~* ${HIRING_SYSTEM_LINK}::text), (salary_min IS NOT NULL) DESC, (description <> '') DESC, posted_at DESC, id
        ) AS keep
        FROM jobs WHERE closed_at IS NULL
      )
      UPDATE jobs SET duplicate_of = nullif(ranked.keep, jobs.id)
      FROM ranked
      WHERE ranked.id = jobs.id AND jobs.duplicate_of IS DISTINCT FROM nullif(ranked.keep, jobs.id)`,
    prisma.job.updateMany({ where: { closedAt: { not: null }, duplicateOfId: { not: null } }, data: { duplicateOfId: null } }),
  // Over every open job (60k+), this takes seconds: past Prisma's 5-second default.
  ], { timeout: 120_000 });
  return prisma.job.count({ where: { closedAt: null, duplicateOfId: { not: null } } });
}
