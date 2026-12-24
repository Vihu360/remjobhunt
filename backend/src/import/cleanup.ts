import { prisma } from "../db.ts";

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
 * space again. A job someone saved is kept: their saved list shows it as no longer listed. Open jobs are
 * never deleted, however old. A few at a time, passing over jobs an import is writing: those wait for the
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

/** Deletes closed jobs at the end of every day, and soon after a start if the last time was missed. */
export async function cleanUpDaily() {
  const run = async () => {
    try {
      const deleted = await deleteClosedJobs();
      console.log(`Daily clean-up: ${deleted} closed jobs deleted.`);
    } catch (error) {
      console.error("Daily clean-up failed, trying again tomorrow:", error);
    }
  };
  const next = () => setTimeout(() => { next(); void run(); }, lastDue(Date.now()) + DAY - Date.now());
  next();
  const missed = await prisma.job.findFirst({ where: { closedAt: { lt: new Date(lastDue(Date.now())) }, savedBy: { none: {} } }, select: { id: true } });
  if (missed) setTimeout(run, 60_000);
}
