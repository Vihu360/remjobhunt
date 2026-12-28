import { prisma } from "../db.ts";
import { SHOW_DAYS } from "../jobs.ts";

/** The end of the day in India, 23:55, as UTC hours and minutes. */
const AT = { hour: 18, minute: 25 };
const DAY = 86_400_000;
const PER_BATCH = 500;

/** When the daily clean-up was last due, at or before `now`. The next one is a day later. */
export function lastDue(now: number) {
  const due = new Date(now).setUTCHours(AT.hour, AT.minute, 0, 0);
  return due <= now ? due : due - DAY;
}

/**
 * Deletes closed jobs, whose text and search data take most of their space, and lets Postgres use that
 * space again. A job someone saved is kept: their saved list shows it as no longer listed. A few at a time, passing over jobs an import is writing: those wait for the
 * next day. Returns how many were deleted. Only one board's with `boardId`, for tests.
 */
export async function deleteClosedJobs(boardId?: bigint) {
  const closed = await prisma.job.findMany({ where: { boardId, closedAt: { not: null }, savedBy: { none: {} } }, select: { id: true }, orderBy: { id: "asc" } });
  let deleted = 0;
  for (let from = 0; from < closed.length; from += PER_BATCH) {
    const ids = closed.slice(from, from + PER_BATCH).map((job) => job.id);
    // Asked again here: an import may have opened a job since, or someone saved it.
    deleted += await prisma.$executeRaw`
      DELETE FROM jobs WHERE id IN (
        SELECT j.id FROM jobs j
        WHERE j.id = ANY(${ids}::bigint[]) AND j.closed_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM saved_jobs s WHERE s.job_id = j.id)
        ORDER BY j.id FOR UPDATE SKIP LOCKED)`;
  }
  if (deleted) await prisma.$executeRawUnsafe("VACUUM (ANALYZE) jobs");
  return deleted;
}

/**
 * Deletes open jobs too old for the site to show (SHOW_DAYS), except ones someone saved. They're remembered in
 * old_jobs, so imports neither ask their boards for them again nor take them for new. Like deleteClosedJobs, it
 * passes over jobs being written. Returns how many were deleted. Only one board's with `boardId`, for tests.
 */
export async function deleteOldJobs(boardId: bigint | null = null) {
  let deleted = 0;
  for (let after = 0n; ;) {
    const batch = await prisma.$queryRaw<{ id: bigint }[]>`
      SELECT j.id FROM jobs j
      WHERE j.id > ${after} AND j.closed_at IS NULL AND j.posted_at < now() - make_interval(days => ${SHOW_DAYS})
        AND (${boardId}::bigint IS NULL OR j.board_id = ${boardId}::bigint)
        AND NOT EXISTS (SELECT 1 FROM saved_jobs s WHERE s.job_id = j.id)
      ORDER BY j.id LIMIT ${PER_BATCH}`;
    if (!batch.length) break;
    after = batch[batch.length - 1].id;
    // Asked again here: an import may have given a job a new date since, or someone saved it.
    deleted += await prisma.$executeRaw`
      WITH gone AS (
        DELETE FROM jobs WHERE id IN (
          SELECT j.id FROM jobs j
          WHERE j.id = ANY(${batch.map((job) => job.id)}::bigint[]) AND j.closed_at IS NULL
            AND j.posted_at < now() - make_interval(days => ${SHOW_DAYS})
            AND NOT EXISTS (SELECT 1 FROM saved_jobs s WHERE s.job_id = j.id)
          ORDER BY j.id FOR UPDATE SKIP LOCKED)
        RETURNING board_id, external_id, posted_at, location_text, employment_type
      )
      INSERT INTO old_jobs (board_id, external_id, posted_at, location_text, employment_type)
      SELECT board_id, external_id, posted_at, location_text, employment_type FROM gone
      ON CONFLICT (board_id, external_id) DO UPDATE SET posted_at = excluded.posted_at`;
  }
  if (deleted) await prisma.$executeRawUnsafe("VACUUM (ANALYZE) jobs");
  return deleted;
}

/** Jobs whose text is cleared at once: a small write each, as the text itself is only dropped. */
const TEXTS_PER_BATCH = 2000;

/**
 * Clears the text of open jobs too old for the site to show. The jobs stay, with everything else about
 * them: these are the ones deleteOldJobs keeps because someone saved them. Like deleteClosedJobs, it passes over jobs being written. Returns how many were
 * cleared. Only one board's with `boardId`, for tests.
 */
export async function clearOldTexts(boardId: bigint | null = null) {
  let cleared = 0;
  for (let after = 0n; ;) {
    const batch = await prisma.$queryRaw<{ id: bigint }[]>`
      SELECT id FROM jobs
      WHERE id > ${after} AND closed_at IS NULL AND posted_at < now() - make_interval(days => ${SHOW_DAYS}) AND description <> ''
        AND (${boardId}::bigint IS NULL OR board_id = ${boardId}::bigint)
      ORDER BY id LIMIT ${TEXTS_PER_BATCH}`;
    if (!batch.length) break;
    after = batch[batch.length - 1].id;
    // Asked again here: an import may have given a job a new date since.
    cleared += await prisma.$executeRaw`
      UPDATE jobs SET description = '' WHERE id IN (
        SELECT id FROM jobs
        WHERE id = ANY(${batch.map((job) => job.id)}::bigint[]) AND posted_at < now() - make_interval(days => ${SHOW_DAYS})
        ORDER BY id FOR UPDATE SKIP LOCKED)`;
  }
  if (cleared) await prisma.$executeRawUnsafe("VACUUM (ANALYZE) jobs");
  return cleared;
}

/** Deletes closed and old jobs, and clears the texts of old ones someone saved, at the end of every day, and soon after a start if the last time was missed. */
export async function cleanUpDaily() {
  const run = async () => {
    try {
      const deleted = await deleteClosedJobs();
      const old = await deleteOldJobs();
      const cleared = await clearOldTexts();
      console.log(`Daily clean-up: ${deleted} closed and ${old} old jobs deleted, the text of ${cleared} saved ones cleared.`);
    } catch (error) {
      console.error("Daily clean-up failed, trying again tomorrow:", error);
    }
  };
  const next = () => setTimeout(() => { next(); void run(); }, lastDue(Date.now()) + DAY - Date.now());
  next();
  const missed = await prisma.job.findFirst({ where: { closedAt: { lt: new Date(lastDue(Date.now())) }, savedBy: { none: {} } }, select: { id: true } });
  if (missed) setTimeout(run, 60_000);
}
